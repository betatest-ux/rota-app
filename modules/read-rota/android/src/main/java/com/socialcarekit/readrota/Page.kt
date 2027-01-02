package com.socialcarekit.readrota

import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/** One line of writing: its corners clockwise from the top left, and if it is white on dark. */
class Line(val quad: DoubleArray, val light: Boolean)

/** A page in shades of grey, 0 being black. The same as Page.swift, so a fix in one goes in both. */
class Page(val width: Int, val height: Int, val grey: ByteArray) {
  private fun shade(x: Int, y: Int) = grey[y * width + x].toInt() and 0xff

  /** A smaller copy. Each pixel is the average of those it covers. */
  fun small(longest: Int): Page {
    val scale = max(width, height).toDouble() / longest
    if (scale <= 1) return this
    val w = (width / scale).toInt()
    val h = (height / scale).toInt()
    val out = ByteArray(w * h)
    for (y in 0 until h) {
      val top = (y * scale).toInt()
      val bottom = min(height, max(top + 1, ((y + 1) * scale).toInt()))
      for (x in 0 until w) {
        val left = (x * scale).toInt()
        val right = min(width, max(left + 1, ((x + 1) * scale).toInt()))
        var sum = 0
        for (row in top until bottom) for (column in left until right) sum += shade(column, row)
        out[y * w + x] = (sum / ((bottom - top) * (right - left))).toByte()
      }
    }
    return Page(w, h, out)
  }

  /** Cuts out one line of writing, makes it level, dark on white and a little sharper. */
  fun cut(line: Line, tall: Int = 36, room: Int = 10): Page? {
    val q = line.quad
    if (q.size != 8) return null
    fun side(a: Int, b: Int) = hypot(q[b] - q[a], q[b + 1] - q[a + 1])
    val high = (side(0, 6) + side(2, 4)) / 2
    val long = (side(0, 2) + side(6, 4)) / 2
    if (!(high >= 3) || !(long >= 2)) return null
    val wide = (long * tall / high).toInt().coerceIn(8, 4000)
    val values = FloatArray(wide * tall)
    // Two looks each way when the writing is large, so that nothing is missed between pixels.
    val looks = if (high > tall * 1.5) 2 else 1
    for (y in 0 until tall) {
      for (x in 0 until wide) {
        var sum = 0.0
        for (i in 0 until looks) {
          for (j in 0 until looks) {
            val v = (y + (i + 0.5) / looks) / tall
            val u = (x + (j + 0.5) / looks) / wide
            val px = (q[0] * (1 - u) + q[2] * u) * (1 - v) + (q[6] * (1 - u) + q[4] * u) * v
            val py = (q[1] * (1 - u) + q[3] * u) * (1 - v) + (q[7] * (1 - u) + q[5] * u) * v
            sum += at(px - 0.5, py - 0.5)
          }
        }
        val value = (sum / (looks * looks)).toFloat()
        values[y * wide + x] = if (line.light) 255 - value else value
      }
    }
    val around = blur(values, wide, tall)
    for (i in values.indices) values[i] = (2 * values[i] - around[i]).coerceIn(0f, 255f)
    val sorted = values.sortedArray()
    val low = sorted[sorted.size / 50]
    val range = max(1f, sorted[sorted.size * 4 / 5] - low)
    val w = wide + room * 2
    val h = tall + room * 2
    val out = ByteArray(w * h) { 255.toByte() }
    for (y in 0 until tall) {
      for (x in 0 until wide) {
        val value = (values[y * wide + x] - low) * 255 / range
        out[(y + room) * w + x + room] = value.coerceIn(0f, 255f).toInt().toByte()
      }
    }
    return Page(w, h, out)
  }

  private fun at(x: Double, y: Double): Double {
    val cx = x.coerceIn(0.0, width - 1.0)
    val cy = y.coerceIn(0.0, height - 1.0)
    val x0 = cx.toInt()
    val y0 = cy.toInt()
    val x1 = min(width - 1, x0 + 1)
    val y1 = min(height - 1, y0 + 1)
    val fx = cx - x0
    val fy = cy - y0
    val top = shade(x0, y0) * (1 - fx) + shade(x1, y0) * fx
    val bottom = shade(x0, y1) * (1 - fx) + shade(x1, y1) * fx
    return top * (1 - fy) + bottom * fy
  }
}

/** A weighted average of what is around each pixel. */
private fun blur(values: FloatArray, width: Int, height: Int): FloatArray {
  val reach = 7
  val weights = FloatArray(reach * 2 + 1) { kotlin.math.exp(-(it - reach) * (it - reach) / 13.2).toFloat() }
  val total = weights.sum()
  fun pass(from: FloatArray, across: Boolean) =
    FloatArray(from.size) { i ->
      val x = i % width
      val y = i / width
      var sum = 0f
      for (k in -reach..reach) {
        val at =
          if (across) y * width + (x + k).coerceIn(0, width - 1)
          else (y + k).coerceIn(0, height - 1) * width + x
        sum += from[at] * weights[k + reach]
      }
      sum / total
    }
  return pass(pass(values, true), false)
}
