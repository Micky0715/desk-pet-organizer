'use strict';
// Test-only replacement for the worker entry point in paired measurements.
const backend=require('../src/vision/onnx-segmenter');
const create=backend.create;
const arena=process.argv.includes('arena');
const pattern=!process.argv.includes('dynamic');
backend.create=()=>create('u2netp',{arena,pattern});
require('../src/vision/inference-worker');
