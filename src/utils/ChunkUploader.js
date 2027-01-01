import axios from 'axios';
import {
  initChunkUpload,
  uploadChunk,
  completeChunkUpload,
  getChunkUploadStatus,
  cancelChunkUpload
} from '../services/createApp';

/**
 * 分片上传工具类
 * 支持断点续传、并发上传、暂停/取消中止在途分片与进度追踪
 */
class ChunkUploader {
  constructor(file, eventID, options = {}) {
    this.file = file;
    this.eventID = eventID;
    this.uploadUrl = options.uploadUrl || '';
    this.sessionID = null;
    this.chunkSize = options.chunkSize || 5 * 1024 * 1024; // 默认5MB
    this.concurrency = options.concurrency || 2; // 默认2并发，进度更平稳且便于暂停控制
    this.maxRetries = options.maxRetries || 3;
    this.uploadedChunks = [];
    this.totalChunks = 0;
    this.onProgress = null;
    this.isUploading = false;
    this.isPaused = false;
    this.isCanceled = false;
    this.uploadPromises = [];
    this.cancelSources = new Set();
    this.api = options.api || {
      initChunkUpload,
      uploadChunk,
      completeChunkUpload,
      getChunkUploadStatus,
      cancelChunkUpload
    };
    this.createCancelToken = options.createCancelToken || (() => axios.CancelToken.source());
  }

  emitProgress() {
    if (!this.onProgress || this.isPaused || this.isCanceled || !this.totalChunks) {
      return;
    }
    const raw = (this.uploadedChunks.length / this.totalChunks) * 100;
    // 在 /upload/complete 真正完成合并前将分片进度封顶为 99%，避免暂停前误显示 100%
    const progress = this.uploadedChunks.length >= this.totalChunks ? 99 : Math.min(99, raw);
    this.onProgress(progress);
  }

  abortActiveRequests(reason) {
    this.cancelSources.forEach(source => {
      try {
        if (source && typeof source.cancel === 'function') {
          source.cancel(reason);
        }
      } catch (_) {
        // ignore cancel errors
      }
    });
    this.cancelSources.clear();
  }

  /**
   * 开始上传
   * @param {Function} onProgress - 进度回调函数 (progress) => {}
   * @returns {Promise<string|null>} 完成时返回文件路径，暂停或取消时返回 null
   */
  async upload(onProgress) {
    this.onProgress = onProgress;
    this.isUploading = true;
    this.isPaused = false;
    this.isCanceled = false;

    try {
      // 1. 初始化上传会话
      await this.initSession();
      if (this.isPaused || this.isCanceled) {
        this.isUploading = false;
        return null;
      }

      // 2. 上传所有分片
      await this.uploadAllChunks();
      if (this.isPaused || this.isCanceled) {
        this.isUploading = false;
        return null;
      }

      // 3. 完成上传
      const filePath = await this.complete();
      if (this.isPaused || this.isCanceled) {
        this.isUploading = false;
        return null;
      }

      if (this.onProgress) {
        this.onProgress(100);
      }
      this.isUploading = false;
      return filePath;
    } catch (error) {
      this.isUploading = false;
      if (this.isPaused || this.isCanceled) {
        return null;
      }
      throw error;
    }
  }

  /**
   * 断点续传
   * @param {Function} onProgress - 进度回调函数
   * @returns {Promise<string|null>} 完成时返回文件路径，暂停或取消时返回 null
   */
  async resume(onProgress) {
    this.onProgress = onProgress;
    this.isUploading = true;
    this.isPaused = false;
    this.isCanceled = false;

    try {
      // 查询上传状态，获取已上传的分片；如尚未建会话则重新初始化
      if (!this.sessionID) {
        await this.initSession();
      } else {
        const res = await this.api.getChunkUploadStatus({
          event_id: this.eventID,
          upload_url: this.uploadUrl,
          session_id: this.sessionID
        });

        if (res && res.response_data && res.response_data.bean) {
          this.uploadedChunks = res.response_data.bean.uploaded_chunks || [];
          this.totalChunks = res.response_data.bean.total_chunks || this.totalChunks;
          this.emitProgress();
        }
      }

      if (this.isPaused || this.isCanceled) {
        this.isUploading = false;
        return null;
      }

      // 继续上传剩余分片
      await this.uploadAllChunks();
      if (this.isPaused || this.isCanceled) {
        this.isUploading = false;
        return null;
      }

      // 完成上传
      const filePath = await this.complete();
      if (this.isPaused || this.isCanceled) {
        this.isUploading = false;
        return null;
      }

      if (this.onProgress) {
        this.onProgress(100);
      }
      this.isUploading = false;
      return filePath;
    } catch (error) {
      this.isUploading = false;
      if (this.isPaused || this.isCanceled) {
        return null;
      }
      throw error;
    }
  }

  /**
   * 暂停上传（立即中止在途分片请求，防止进度继续推进或触发 /upload/complete）
   */
  pause() {
    this.isPaused = true;
    this.isUploading = false;
    this.abortActiveRequests('upload paused');
  }

  /**
   * 取消上传
   */
  async cancel() {
    this.isPaused = true;
    this.isCanceled = true;
    this.isUploading = false;
    this.abortActiveRequests('upload canceled');

    if (this.sessionID) {
      try {
        await this.api.cancelChunkUpload({
          event_id: this.eventID,
          upload_url: this.uploadUrl,
          session_id: this.sessionID
        });
      } catch (error) {
        console.error('取消上传失败:', error);
      }
    }
  }

  /**
   * 初始化上传会话
   */
  async initSession() {
    const res = await this.api.initChunkUpload({
      event_id: this.eventID,
      upload_url: this.uploadUrl,
      file_name: this.file.name,
      file_size: this.file.size,
      chunk_size: this.chunkSize
    });

    if (res && res.response_data && res.response_data.bean) {
      const data = res.response_data.bean;
      this.sessionID = data.session_id;
      this.totalChunks = data.total_chunks;
      this.uploadedChunks = data.uploaded_chunks || [];
      this.chunkSize = data.chunk_size || this.chunkSize;

      // 如果已有上传进度，更新进度条
      if (this.uploadedChunks.length > 0) {
        this.emitProgress();
      }
    } else {
      throw new Error('初始化上传会话失败');
    }
  }

  /**
   * 上传所有分片
   */
  async uploadAllChunks() {
    // 获取需要上传的分片索引
    const chunksToUpload = [];
    for (let i = 0; i < this.totalChunks; i++) {
      if (!this.uploadedChunks.includes(i)) {
        chunksToUpload.push(i);
      }
    }

    // 使用并发控制上传
    await this.uploadChunksWithConcurrency(chunksToUpload);
  }

  /**
   * 使用并发控制上传分片
   */
  async uploadChunksWithConcurrency(chunkIndexes) {
    const queue = [...chunkIndexes];
    const executing = [];
    const retryCounts = {};
    let fatalError = null;

    while ((queue.length > 0 || executing.length > 0) && !fatalError) {
      if (this.isPaused || this.isCanceled) {
        break;
      }

      // 控制并发数
      while (executing.length < this.concurrency && queue.length > 0 && !this.isPaused && !this.isCanceled) {
        const chunkIndex = queue.shift();
        const promise = this.uploadSingleChunk(chunkIndex)
          .catch(error => {
            if (this.isPaused || this.isCanceled) {
              return;
            }
            retryCounts[chunkIndex] = (retryCounts[chunkIndex] || 0) + 1;
            if (retryCounts[chunkIndex] <= this.maxRetries) {
              console.error(`分片 ${chunkIndex} 上传失败，准备第 ${retryCounts[chunkIndex]} 次重试:`, error);
              queue.push(chunkIndex);
            } else {
              fatalError = error;
            }
          })
          .finally(() => {
            const index = executing.indexOf(promise);
            if (index > -1) {
              executing.splice(index, 1);
            }
          });

        executing.push(promise);
      }

      if (executing.length > 0) {
        await Promise.race(executing);
      }
    }

    if (executing.length > 0) {
      await Promise.allSettled(executing);
    }

    if (fatalError && !this.isPaused && !this.isCanceled) {
      throw fatalError;
    }
  }

  /**
   * 上传单个分片
   */
  async uploadSingleChunk(chunkIndex) {
    if (this.isPaused || this.isCanceled) {
      return;
    }
    const start = chunkIndex * this.chunkSize;
    const end = Math.min(start + this.chunkSize, this.file.size);
    const chunk = this.file.slice(start, end);
    const cancelSource = this.createCancelToken();
    if (cancelSource) {
      this.cancelSources.add(cancelSource);
    }

    let res;
    try {
      res = await this.api.uploadChunk({
        event_id: this.eventID,
        upload_url: this.uploadUrl,
        session_id: this.sessionID,
        chunk_index: chunkIndex,
        file: chunk,
        cancelToken: cancelSource ? cancelSource.token : undefined
      });
    } finally {
      if (cancelSource) {
        this.cancelSources.delete(cancelSource);
      }
    }

    if (this.isPaused || this.isCanceled) {
      if (res && res.response_data && res.response_data.bean && !this.uploadedChunks.includes(chunkIndex)) {
        this.uploadedChunks.push(chunkIndex);
      }
      return;
    }

    if (res && res.response_data && res.response_data.bean) {
      if (!this.uploadedChunks.includes(chunkIndex)) {
        this.uploadedChunks.push(chunkIndex);
      }
      this.emitProgress();
    } else {
      throw new Error(`分片 ${chunkIndex} 上传失败`);
    }
  }

  /**
   * 完成上传
   */
  async complete() {
    if (this.isPaused || this.isCanceled) {
      return null;
    }
    const res = await this.api.completeChunkUpload({
      event_id: this.eventID,
      upload_url: this.uploadUrl,
      session_id: this.sessionID
    });

    if (res && res.response_data && res.response_data.bean) {
      return res.response_data.bean.file_path;
    }
    throw new Error('完成上传失败');
  }

  /**
   * 获取当前上传状态
   */
  async getStatus() {
    if (!this.sessionID) {
      return null;
    }

    const res = await this.api.getChunkUploadStatus({
      event_id: this.eventID,
      upload_url: this.uploadUrl,
      session_id: this.sessionID
    });

    if (res && res.response_data && res.response_data.bean) {
      return res.response_data.bean;
    }

    return null;
  }
}

export default ChunkUploader;
