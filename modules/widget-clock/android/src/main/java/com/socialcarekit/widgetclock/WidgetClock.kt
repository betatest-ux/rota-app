package com.socialcarekit.widgetclock

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import org.json.JSONArray

/** Shows each entry of a widget's timeline when its time comes. */
internal object WidgetClock {
  private const val TEN_MINUTES = 10 * 60_000L

  // Where expo-widgets 58 keeps what each widget shows, and what it calls them. Check these when
  // updating it: WidgetsStorage.kt, WidgetObject.kt and WidgetProviderNames.kt.
  private const val EXPO_WIDGETS = "expo.modules.widgets"
  private fun propsKey(widget: String) = "__expo_widgets_${widget}_props"
  fun provider(context: Context, widget: String) =
    ComponentName(context.packageName, "${context.packageName}.${widget}Provider")

  private fun timelines(context: Context) =
    context.getSharedPreferences("widget-clock", Context.MODE_PRIVATE)

  fun setTimeline(context: Context, widget: String, entries: String) {
    timelines(context).edit().putString(widget, entries).commit()
    refresh(context)
  }

  fun refresh(context: Context) {
    val now = System.currentTimeMillis()
    val shown = context.getSharedPreferences(EXPO_WIDGETS, Context.MODE_PRIVATE)
    var next = Long.MAX_VALUE
    for ((widget, saved) in timelines(context).all) {
      val entries = JSONArray(saved as? String ?: continue)
      var props: String? = null
      for (i in 0 until entries.length()) {
        val entry = entries.getJSONObject(i)
        val at = entry.getLong("at")
        if (at <= now) props = entry.getJSONObject("props").toString()
        else {
          next = minOf(next, at)
          break
        }
      }
      if (props == null || props == shown.getString(propsKey(widget), null)) continue
      shown.edit().putString(propsKey(widget), props).commit()
      redraw(context, widget)
    }
    setAlarm(context, next)
  }

  private fun redraw(context: Context, widget: String) {
    val provider = provider(context, widget)
    val ids = AppWidgetManager.getInstance(context).getAppWidgetIds(provider)
    if (ids.isEmpty()) return
    context.sendBroadcast(
      Intent(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
        .setComponent(provider)
        .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
    )
  }

  private fun setAlarm(context: Context, at: Long) {
    val alarms = context.getSystemService(AlarmManager::class.java) ?: return
    val intent = PendingIntent.getBroadcast(
      context,
      0,
      Intent(context, WidgetClockReceiver::class.java),
      PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
    )
    alarms.cancel(intent)
    // It does not wake the phone. Nobody can see a widget while it is asleep.
    if (at == Long.MAX_VALUE) return
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarms.canScheduleExactAlarms()) {
      alarms.setExact(AlarmManager.RTC, at, intent)
    } else {
      alarms.setWindow(AlarmManager.RTC, at, TEN_MINUTES, intent)
    }
  }
}

class WidgetClockReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    try {
      WidgetClock.refresh(context.applicationContext)
    } catch (error: Exception) {
      // An old widget is better than a crash. It is put right when the app is next opened.
      Log.w("WidgetClock", "The widgets could not be refreshed", error)
    }
  }
}
