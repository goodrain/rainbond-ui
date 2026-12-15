function resolveDeployErrorNotification(err, formatMessage) {
  const errorStatus =
    (err && err.status) || (err && err.response && err.response.status);
  const errorData =
    (err && err.data) || (err && err.response && err.response.data) || {};
  const msgShow = String(errorData.msg_show || '').trim();
  const msg = String(errorData.msg || '').trim().toLowerCase();

  if (errorStatus === 409) {
    const isBusyConflict =
      !msgShow ||
      msg === 'wait a moment please' ||
      msg === 'just wait a moment' ||
      /操作过于频繁|正在处理/.test(msgShow);

    if (isBusyConflict) {
      return {
        type: 'warning',
        message: formatMessage({ id: 'notification.warn.building' })
      };
    }

    return {
      type: 'error',
      message: msgShow
    };
  }

  return {
    type: 'error',
    message: msgShow || formatMessage({ id: 'notification.warn.error' })
  };
}

module.exports = {
  resolveDeployErrorNotification
};
