class Point {
  constructor(x, y) {
    this.x = x
    this.y = y
  }

  clone() {
    return new Point(this.x, this.y)
  }

  distanceToSquared(other) {
    const dx = this.x - other.x
    const dy = this.y - other.y
    return dx * dx + dy * dy
  }

  distanceTo(other) {
    return Math.sqrt(this.distanceToSquared(other))
  }

  addScaledVector(other, scale) {
    this.x += other.x * scale
    this.y += other.y * scale
    return this
  }

  add(other) {
    return this.addScaledVector(other, 1)
  }

  sub(other) {
    return this.addScaledVector(other, -1)
  }

  multiplyScalar(scale) {
    this.x *= scale
    this.y *= scale
    return this
  }

  normalize() {
    return this.multiplyScalar(1 / (Math.sqrt(this.x * this.x + this.y * this.y) || 1))
  }
}
