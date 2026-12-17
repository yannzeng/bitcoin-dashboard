const TWO_POW_32 = 4294967296;

export async function fetchLiveOverlay(baseSummary, baseDifficulty) {
  const result = {
    isLive: false,
    fetchedAtLocal: new Date().toLocaleTimeString('zh-CN', { hour12: false }),
    spotPriceUSD: baseSummary?.spotPriceUSD || 0,
    nextRetarget: baseDifficulty?.nextRetarget || null,
    liveHashpriceUSD: baseSummary?.hashpriceUSD || 0,
    liveCostToPriceRatio: baseSummary?.costToPriceRatio || 1,
  };

  try {
    const [priceRes, diffRes] = await Promise.allSettled([
      fetch('https://api.coinbase.com/v2/prices/BTC-USD/spot').then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
      ),
      fetch('https://mempool.space/api/v1/difficulty-adjustment').then((r) =>
        r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))
      ),
    ]);

    if (priceRes.status === 'fulfilled' && priceRes.value?.data?.amount) {
      result.spotPriceUSD = Number(priceRes.value.data.amount);
      result.isLive = true;
    } else {
      // Fallback to mempool.space price endpoint
      const mp = await fetch('https://mempool.space/api/v1/prices').then((r) =>
        r.ok ? r.json() : null
      );
      if (mp?.USD) {
        result.spotPriceUSD = Number(mp.USD);
        result.isLive = true;
      }
    }

    if (diffRes.status === 'fulfilled' && diffRes.value) {
      const d = diffRes.value;
      result.nextRetarget = {
        progressPercent: Number(d.progressPercent || 0),
        estimatedChangePct: Number(d.difficultyChange || 0),
        remainingBlocks: Number(d.remainingBlocks || 0),
        estimatedRetargetDate: d.estimatedRetargetDate
          ? new Date(d.estimatedRetargetDate).toISOString().slice(0, 10)
          : baseDifficulty?.nextRetarget?.estimatedRetargetDate,
      };
      result.isLive = true;
    }

    // Recompute 0-lag live Hashprice & Cost/Price inversion ratio from live spot price
    const diffRaw = (baseDifficulty?.currentDifficultyT || 134.68) * 1e12;
    const rewardBTC = baseSummary?.blockRewardBTC || 3.146;
    const expectedBlocksPerPhDay = (86400 * 1e15) / (diffRaw * TWO_POW_32);
    result.liveHashpriceUSD = expectedBlocksPerPhDay * rewardBTC * result.spotPriceUSD;

    if (result.spotPriceUSD > 0 && baseSummary?.costL3NetTotalUSD) {
      result.liveCostToPriceRatio = baseSummary.costL3NetTotalUSD / result.spotPriceUSD;
    }
  } catch (err) {
    console.warn('[LiveFeed] Using static snapshot fallback:', err);
  }

  return result;
}
