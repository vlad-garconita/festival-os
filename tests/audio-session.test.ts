import assert from "node:assert/strict";
import { test } from "node:test";
import { preferPlayback, releaseMicrophone, takeMicrophone } from "../lib/audio-session";

const session = { type: "auto" };
Object.defineProperty(navigator, "audioSession", { value: session, configurable: true });

test("alarma cere „playback” când microfonul e liber", () => {
  preferPlayback();
  assert.equal(session.type, "playback");
});

test("o atingere a ecranului nu ia microfonul apelului", () => {
  preferPlayback();
  takeMicrophone("apel");
  assert.equal(session.type, "play-and-record");
  preferPlayback();
  assert.equal(session.type, "play-and-record");
  releaseMicrophone("apel");
  assert.equal(session.type, "auto");
});

test("modul se eliberează doar când nimeni nu mai folosește microfonul", () => {
  takeMicrophone("apel");
  takeMicrophone("dictare");
  releaseMicrophone("dictare");
  assert.equal(session.type, "play-and-record");
  releaseMicrophone("apel");
  preferPlayback();
  releaseMicrophone("apel");
  assert.equal(session.type, "playback");
});
