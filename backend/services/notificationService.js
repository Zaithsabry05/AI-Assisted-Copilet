const Notification = require('../models/Notification');

const createNotification = async ({
  userId,
  recipientEmail,
  title,
  message,
  type = 'INFO',
  link = '',
  relatedEntityType = '',
  relatedEntityId = ''
}) => {
  return await Notification.create({
    userId,
    recipientEmail,
    title,
    message,
    type,
    link,
    relatedEntityType,
    relatedEntityId
  });
};

module.exports = { createNotification };