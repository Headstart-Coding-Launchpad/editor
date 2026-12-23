// Groups values that are joined together, e.g. every pin on the same run of wire.
export class UnionFind {
  constructor(values = []) {
    this.parent = new Map()
    values.forEach((value) => this.add(value))
  }

  add(value) {
    if (value && !this.parent.has(value)) this.parent.set(value, value)
  }

  find(value) {
    this.add(value)
    const parent = this.parent.get(value)
    if (parent === value) return value
    const root = this.find(parent)
    this.parent.set(value, root)
    return root
  }

  union(a, b) {
    if (!a || !b) return
    const rootA = this.find(a)
    const rootB = this.find(b)
    if (rootA !== rootB) this.parent.set(rootB, rootA)
  }
}
