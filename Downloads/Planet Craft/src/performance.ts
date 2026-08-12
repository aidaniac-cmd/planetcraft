export interface GenerationMetricsSnapshot {
  radius: number;
  seed: number;
  chunksGenerated: number;
  chunksWaiting: number;
  averageChunkMilliseconds: number;
  worstChunkMilliseconds: number;
  noiseEvaluations: number;
  blocksEvaluated: number;
  blocksWritten: number;
  skippedEmptyCoordinates: number;
  structuresGenerated: number;
  cacheHits: number;
  cacheMisses: number;
  generationMillisecondsThisTick: number;
}

export class GenerationMetrics {
  chunksGenerated = 0;
  noiseEvaluations = 0;
  blocksEvaluated = 0;
  blocksWritten = 0;
  skippedEmptyCoordinates = 0;
  structuresGenerated = 0;
  cacheHits = 0;
  cacheMisses = 0;
  private totalChunkMilliseconds = 0;
  private worstChunkMilliseconds = 0;

  completeChunk(milliseconds: number): void {
    this.chunksGenerated++;
    this.totalChunkMilliseconds += milliseconds;
    this.worstChunkMilliseconds = Math.max(this.worstChunkMilliseconds, milliseconds);
  }

  snapshot(radius: number, seed: number, chunksWaiting: number, tickMilliseconds: number): GenerationMetricsSnapshot {
    return {
      radius, seed, chunksGenerated: this.chunksGenerated, chunksWaiting,
      averageChunkMilliseconds: this.chunksGenerated ? this.totalChunkMilliseconds / this.chunksGenerated : 0,
      worstChunkMilliseconds: this.worstChunkMilliseconds,
      noiseEvaluations: this.noiseEvaluations,
      blocksEvaluated: this.blocksEvaluated,
      blocksWritten: this.blocksWritten,
      skippedEmptyCoordinates: this.skippedEmptyCoordinates,
      structuresGenerated: this.structuresGenerated,
      cacheHits: this.cacheHits,
      cacheMisses: this.cacheMisses,
      generationMillisecondsThisTick: tickMilliseconds,
    };
  }
}

export class GenerationBudget {
  private tick = -1;
  private operations = 0;
  private blocks = 0;
  private chunks = 0;
  private startedAt = 0;
  private elapsed = 0;

  constructor(
    private readonly maxOperations: number,
    private readonly maxBlocks: number,
    private readonly maxChunks: number,
    private readonly maxMilliseconds: number,
  ) {}

  private reset(currentTick: number): void {
    if (currentTick === this.tick) return;
    this.tick = currentTick;
    this.operations = 0;
    this.blocks = 0;
    this.chunks = 0;
    this.startedAt = Date.now();
    this.elapsed = 0;
  }

  canStartChunk(currentTick: number): boolean {
    this.reset(currentTick);
    if (this.chunks >= this.maxChunks || this.exhausted()) return false;
    this.chunks++;
    return true;
  }

  recordWrite(currentTick: number, blocks: number): boolean {
    this.reset(currentTick);
    this.operations++;
    this.blocks += blocks;
    this.elapsed = Date.now() - this.startedAt;
    return this.exhausted();
  }

  milliseconds(currentTick: number): number {
    this.reset(currentTick);
    return Math.max(this.elapsed, Date.now() - this.startedAt);
  }

  private exhausted(): boolean {
    return this.operations >= this.maxOperations || this.blocks >= this.maxBlocks
      || Date.now() - this.startedAt >= this.maxMilliseconds;
  }
}
