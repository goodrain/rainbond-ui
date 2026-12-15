const assert = require('assert');
const { resolveDeployErrorNotification } = require('./deployError');

const fakeFormatMessage = ({ id }) => {
  if (id === 'notification.warn.building') {
    return '当前组件有任务正在处理，请稍后再构建';
  }
  if (id === 'notification.warn.error') {
    return '操作失败';
  }
  return id;
};

assert.deepStrictEqual(
  resolveDeployErrorNotification(
    {
      status: 409,
      data: {
        msg: 'cnb runtime configuration changed',
        msg_show: '当前构建环境不支持所选版本 18.20.0，请先前往构建源选择可用版本并保存后再构建'
      }
    },
    fakeFormatMessage
  ),
  {
    type: 'error',
    message: '当前构建环境不支持所选版本 18.20.0，请先前往构建源选择可用版本并保存后再构建'
  }
);

assert.deepStrictEqual(
  resolveDeployErrorNotification(
    {
      response: {
        status: 409,
        data: {
          msg: 'wait a moment please',
          msg_show: '操作过于频繁，请稍后重试'
        }
      }
    },
    fakeFormatMessage
  ),
  {
    type: 'warning',
    message: '当前组件有任务正在处理，请稍后再构建'
  }
);

assert.deepStrictEqual(
  resolveDeployErrorNotification({ status: 409 }, fakeFormatMessage),
  {
    type: 'warning',
    message: '当前组件有任务正在处理，请稍后再构建'
  }
);

assert.deepStrictEqual(
  resolveDeployErrorNotification(
    { status: 400, data: { msg_show: '参数错误' } },
    fakeFormatMessage
  ),
  {
    type: 'error',
    message: '参数错误'
  }
);

assert.deepStrictEqual(
  resolveDeployErrorNotification({ status: 500 }, fakeFormatMessage),
  {
    type: 'error',
    message: '操作失败'
  }
);

console.log('deploy error helper tests passed');
