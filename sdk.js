// Thin wrapper around PokiSDK. The game stays playable if the SDK is missing or blocked,
// and gameplayStart/gameplayStop can never fire twice in a row.
const Sdk = (() => {
  const P = () => window.PokiSDK;
  let ready = false, playing = false;
  const call = (name, ...a) => { try { if (ready) return P()[name](...a); } catch (e) {} };
  return {
    get playing() { return playing; },
    async init() {
      if (!P()) return;
      try {
        await Promise.race([P().init(), new Promise((_, no) => setTimeout(no, 4000))]);
        ready = true;
      } catch (e) {}
    },
    // If the player was quicker than the SDK, report the start once it is ready.
    loaded() { call('gameLoadingFinished'); if (playing) call('gameplayStart'); },
    start() { if (!playing) { playing = true; call('gameplayStart'); } },
    stop() { if (playing) { playing = false; call('gameplayStop'); } },
    async midroll() {
      try { await call('commercialBreak'); } catch (e) {}
    },
    // Without the SDK there is no ad, so there is no reward.
    async rewarded() { try { return !!(await call('rewardedBreak')); } catch (e) { return false; } },
  };
})();
