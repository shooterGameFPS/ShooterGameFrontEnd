// Minimal browser stubs so three's FBXLoader / GLTFExporter run in Node.
globalThis.self = globalThis;
globalThis.window = globalThis;
const fakeImg = () => ({ addEventListener() {}, removeEventListener() {}, set src(v) {}, style: {} });
globalThis.document = { createElementNS: () => fakeImg(), createElement: () => fakeImg() };
globalThis.URL.createObjectURL = () => 'blob:stub';
globalThis.FileReader = class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then(b => {
      this.result = b;
      this.onloadend?.();
      this.onload?.({ target: this });
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then(b => {
      this.result = 'data:application/octet-stream;base64,' + Buffer.from(b).toString('base64');
      this.onloadend?.();
    });
  }
};
