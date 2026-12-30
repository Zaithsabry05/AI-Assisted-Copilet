const uploadConfig = require('../config/multer');
const ApiResponse = require('../utils/apiResponse');

const uploadSingleCV = (req, res, next) => {
  const upload = uploadConfig.single('cv');
  upload(req, res, (err) => {
    if (err) {
      const msg = err.code === 'LIMIT_FILE_SIZE' ? 'CV file exceeds the 5MB size limit' : err.message;
      return ApiResponse.error(res, msg, 400);
    }
    next();
  });
};

module.exports = { uploadSingleCV };