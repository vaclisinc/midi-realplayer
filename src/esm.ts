import { resolveAssetBase } from "./asset-base.ts";
import { defineElement, setDefaultAssetBase } from "./midi-realplayer.ts";

declare const __MRP_VERSION__: string;

setDefaultAssetBase(resolveAssetBase(import.meta.url, __MRP_VERSION__));
defineElement();

export * from "./midi-realplayer.ts";

declare global {
  interface HTMLElementTagNameMap {
    "midi-realplayer": import("./midi-realplayer.ts").MidiRealPlayerElement;
  }
}
