import { design } from './designer.js';
onmessage = e => {
  try { postMessage({ lines: design(e.data, (text, lines) => postMessage(text ? { text } : { step: lines })) }); }
  catch (err) { postMessage({ error: err.message }); }
};
