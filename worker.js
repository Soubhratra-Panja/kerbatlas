'use strict';
importScripts('engine.js');
self.onmessage = ({ data }) => {
  try {
    self.postMessage({ result: Atlas.solve(data, (progress) => self.postMessage({ progress })) });
  } catch (e) {
    self.postMessage({ error: e.message });
  }
};
