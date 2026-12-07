const fs = require('fs');
const path = require('path');

module.exports = {
  ios: fs.existsSync(path.join(__dirname, 'GoogleService-Info.plist')),
  android: fs.existsSync(path.join(__dirname, 'google-services.json')),
};
