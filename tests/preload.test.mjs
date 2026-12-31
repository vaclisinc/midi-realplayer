import assert from "node:assert/strict";
import test from "node:test";
import { build } from "esbuild";

const bundle = await build({
  entryPoints: ["src/midi-realplayer.ts"], bundle: true, write: false,
  format: "esm", platform: "node", loader: { ".css": "text" },
  plugins: [{ name: "capture-player-config", setup(b) {
    b.onResolve({ filter: /^\.\/player(\.ts)?$/ }, () => ({ path: "player", namespace: "fake" }));
    b.onLoad({ filter: /.*/, namespace: "fake" }, () => ({ contents: `
      export function createMidiRealPlayer(config) {
        globalThis.testConfigs.push(config);
        return { ready: Promise.resolve(), trackCount: 1, destroy() {}, redraw() {} };
      }
    ` }));
  } }]
});

test("mount and custom elements preload by default, with explicit opt-outs", async (t) => {
  class Element {
    attributes = new Map(); style = { setProperty() {} }; isConnected = true;
    getAttribute(key) { return this.attributes.get(key) ?? null; }
    hasAttribute(key) { return this.attributes.has(key); }
    setAttribute(key, value) { this.attributes.set(key, value); }
    querySelector() { return new Element(); }
    querySelectorAll() { return []; }
    attachShadow() { return this.shadowRoot = new Element(); }
    addEventListener() {}
  }
  const configs = [];
  const globals = {
    testConfigs: configs, HTMLElement: Element,
    document: { baseURI: "https://example.org/", readyState: "complete",
      head: { append() {} }, createElement: () => new Element(), documentElement: new Element() },
    MutationObserver: class { observe() {} disconnect() {} },
    matchMedia: () => ({ addEventListener() {}, removeEventListener() {} }),
    getComputedStyle: () => ({ fontSize: "16px" })
  };
  const descriptors = Object.fromEntries(Object.keys(globals).map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]));
  for (const [key, value] of Object.entries(globals)) Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  const mounted = [];
  t.after(() => {
    for (const player of mounted) player.destroy();
    for (const [key, descriptor] of Object.entries(descriptors)) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else delete globalThis[key];
    }
  });
  const { mount, MidiRealPlayerElement } = await import(`data:text/javascript;base64,${Buffer.from(bundle.outputFiles[0].text).toString("base64")}`);
  for (const [options, expected] of [[{}, true], [{ preloadSoundFont: false }, false], [{ preloadSoundFont: true }, true]]) {
    mounted.push(mount(new Element(), { src: "song.mid", ...options }));
    assert.equal(configs.at(-1).preloadSoundFont, expected);
  }
  for (const [attributes, expected] of [[[], true], [["preload"], true], [["no-preload"], false], [["preload", "no-preload"], false]]) {
    const element = new MidiRealPlayerElement();
    element.setAttribute("src", "song.mid");
    for (const name of attributes) element.setAttribute(name, "");
    element.connectedCallback();
    mounted.push(element.player);
    assert.equal(configs.at(-1).preloadSoundFont, expected);
  }
  assert.ok(MidiRealPlayerElement.observedAttributes.includes("no-preload"));
  await Promise.resolve();
});
