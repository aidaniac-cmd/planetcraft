export class PriorityQueue<T> {
  private readonly heap: Array<{ value: T; priority: number }> = [];

  get length(): number { return this.heap.length; }

  push(value: T, priority: number): void {
    const node = { value, priority };
    this.heap.push(node);
    let index = this.heap.length - 1;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (this.heap[parent]!.priority <= priority) break;
      this.heap[index] = this.heap[parent]!;
      index = parent;
    }
    this.heap[index] = node;
  }

  popMatching(predicate: (value: T) => boolean): T | undefined {
    let best = -1;
    for (let i = 0; i < this.heap.length; i++) {
      if (predicate(this.heap[i]!.value) && (best < 0 || this.heap[i]!.priority < this.heap[best]!.priority)) best = i;
    }
    if (best < 0) return undefined;
    const result = this.heap[best]!.value;
    const last = this.heap.pop()!;
    if (best < this.heap.length) {
      this.heap[best] = last;
      this.rebuild();
    }
    return result;
  }

  peek(): T | undefined { return this.heap[0]?.value; }

  has(predicate: (value: T) => boolean): boolean { return this.heap.some((node) => predicate(node.value)); }

  remove(predicate: (value: T) => boolean): T | undefined {
    return this.popMatching(predicate);
  }

  private rebuild(): void {
    for (let i = (this.heap.length >> 1) - 1; i >= 0; i--) {
      let root = i;
      while (true) {
        const left = root * 2 + 1;
        if (left >= this.heap.length) break;
        const right = left + 1;
        const child = right < this.heap.length && this.heap[right]!.priority < this.heap[left]!.priority ? right : left;
        if (this.heap[root]!.priority <= this.heap[child]!.priority) break;
        [this.heap[root], this.heap[child]] = [this.heap[child]!, this.heap[root]!];
        root = child;
      }
    }
  }
}
