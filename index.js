global.DOMException = global.DOMException || class DOMException extends Error {
  constructor(message, name) {
    super(message);
    this.name = name || 'DOMException';
    this.code = 0;
  }
};
require('expo-router/entry');
