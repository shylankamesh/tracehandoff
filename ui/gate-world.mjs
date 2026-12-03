import {
  BoxGeometry, CanvasTexture, Color, Group, Mesh, MeshBasicMaterial, PerspectiveCamera,
  PlaneGeometry, Scene, SRGBColorSpace, WebGLRenderer,
} from 'three';
import { guidedDemo } from '../public/guided-demo.js';

const palette = {
  ink: '#ecf6ff', muted: '#b0c4dc', border: '#4b6c95', surface: '#12243b',
  ready: '#9df0b7', held: '#ffd282', gate: '#6faafb',
};

function texture(title, sentence, color) {
  const surface = document.createElement('canvas');
  surface.width = 768;
  surface.height = 250;
  const context = surface.getContext('2d');
  context.fillStyle = palette.surface;
  context.fillRect(0, 0, 768, 250);
  context.strokeStyle = palette.border;
  context.lineWidth = 4;
  context.strokeRect(2, 2, 764, 246);
  context.fillStyle = color;
  context.fillRect(0, 0, 7, 250);
  context.font = '700 28px system-ui';
  context.fillText(title, 38, 59);
  context.fillStyle = palette.ink;
  context.font = '500 38px system-ui';
  let line = '', y = 129;
  for (const word of sentence.split(' ')) {
    const joined = (line + ' ' + word).trim();
    if (context.measureText(joined).width > 660) {
      context.fillText(line, 38, y);
      line = word;
      y += 48;
    } else {
      line = joined;
    }
  }
  context.fillText(line, 38, y);
  const image = new CanvasTexture(surface);
  image.colorSpace = SRGBColorSpace;
  return image;
}

export function startGate(canvas, hero) {
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true, powerPreference: 'low-power' });
  if (!context) return () => {};
  const renderer = new WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new Scene();
  const camera = new PerspectiveCamera(32, 1, .1, 45);
  const frame = new Group();
  frame.rotation.y = -.26;
  scene.add(frame);
  const allocations = [];
  const mesh = (geometry, material, parent = scene) => {
    allocations.push(geometry, material);
    const instance = new Mesh(geometry, material);
    parent.add(instance);
    return instance;
  };
  const [conditional, grounded] = guidedDemo.notes.split('\n');
  const card = (title, text, color) => {
    const image = texture(title, text, color);
    allocations.push(image);
    return mesh(new PlaneGeometry(3.25, 1.06), new MeshBasicMaterial({ map: image }));
  };
  const noteA = card('SOURCE · GROUNDED', grounded, palette.muted);
  const noteB = card('SOURCE · CONDITIONAL', conditional, palette.muted);
  const task = card('ILLUSTRATION · ISSUE READY', grounded, palette.ready);
  const held = card('HELD · CONDITIONAL EVIDENCE', conditional, palette.held);
  const gatePlate = mesh(new BoxGeometry(1.3, 3.9, .18), new MeshBasicMaterial({
    color: palette.gate, transparent: true, opacity: .18, depthWrite: false,
  }), frame);
  gatePlate.renderOrder = 2;
  for (const sign of [-1, 1]) {
    const bar = mesh(new BoxGeometry(.055, 3.9, .1), new MeshBasicMaterial({ color: palette.gate }), frame);
    bar.position.x = sign * .65;
    const ledge = mesh(new BoxGeometry(1.35, .07, .12), new MeshBasicMaterial({ color: palette.gate }), frame);
    ledge.position.y = sign * 1.95;
  }

  let frameId = 0, visible = false, start = null, elapsed = 0, pointerX = 0, pointerY = 0;
  let previousDraw = 0;
  const pointer = (event) => {
    const { left, top, width, height } = canvas.getBoundingClientRect();
    pointerX = Math.max(-1, Math.min(1, 2 * (event.clientX - left) / width - 1));
    pointerY = Math.max(-1, Math.min(1, 2 * (event.clientY - top) / height - 1));
  };
  const resize = () => {
    const { width, height } = canvas.getBoundingClientRect();
    if (!width || !height) return;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(950000 / (width * height))));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
  };
  const clamp = value => Math.max(0, Math.min(1, value));
  const ease = value => value * value * (3 - 2 * value);
  function draw(now) {
    if (!visible || document.hidden) { frameId = 0; start = null; return; }
    frameId = requestAnimationFrame(draw);
    if (now - previousDraw < 15) return;
    previousDraw = now;
    if (start === null) start = now - elapsed;
    elapsed = now - start;
    const storyOffset = clamp(-hero.getBoundingClientRect().top / hero.offsetHeight);
    const phase = (elapsed / 7100 + storyOffset * .42) % 1;
    const approach = ease(clamp(phase / .52));
    const transfer = ease(clamp((phase - .47) / .29));
    noteA.position.set(-3.1 + 2.35 * approach, .88, .45);
    noteB.position.set(-3.35 + 2.22 * approach, -.83, .3);
    noteA.rotation.y = noteB.rotation.y = approach * -.22;
    noteA.visible = phase < .52;
    noteB.visible = phase < .49;
    task.visible = phase >= .48;
    task.position.set(.75 + 2.09 * transfer, .86 + .16 * transfer, .42);
    task.rotation.y = .33 * (1 - transfer);
    held.visible = phase >= .47;
    held.position.set(-1.26 - .52 * transfer, -.82 - transfer * .73, .65);
    held.rotation.z = transfer * -.17;
    gatePlate.material.color.set(new Color(phase > .46 && phase < .59 ? palette.held : palette.gate));
    camera.position.set(pointerX * .33 + storyOffset * 1.6, 1.0 - pointerY * .32 + storyOffset, 12 + storyOffset * 1.15);
    camera.lookAt(.05, 0, 0);
    renderer.render(scene, camera);
  }
  const sync = () => {
    if (visible && !document.hidden && !frameId) frameId = requestAnimationFrame(draw);
    if ((!visible || document.hidden) && frameId) {
      cancelAnimationFrame(frameId);
      frameId = 0;
      start = null;
    }
  };
  function dispose() {
    visible = false;
    sync();
    intersection.disconnect();
    sizes.disconnect();
    document.removeEventListener('visibilitychange', sync);
    hero.removeEventListener('pointermove', pointer);
    canvas.removeEventListener('webglcontextlost', dispose);
    canvas.hidden = true;
    delete canvas.parentElement.dataset.webgl;
    for (const resource of allocations) resource.dispose();
    renderer.dispose();
  }
  const intersection = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  });
  const sizes = new ResizeObserver(resize);
  canvas.hidden = false;
  canvas.parentElement.dataset.webgl = 'true';
  resize();
  intersection.observe(canvas);
  sizes.observe(canvas);
  document.addEventListener('visibilitychange', sync);
  hero.addEventListener('pointermove', pointer, { passive: true });
  canvas.addEventListener('webglcontextlost', dispose);
  return dispose;
}
