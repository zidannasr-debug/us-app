// Bundles three.js, its GLTF loader and a soft studio environment into one plain script (window.THREE).
import * as T from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
window.THREE = Object.assign({}, T, { GLTFLoader, RoomEnvironment });
