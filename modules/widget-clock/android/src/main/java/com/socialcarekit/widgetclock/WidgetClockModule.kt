package com.socialcarekit.widgetclock

import android.appwidget.AppWidgetManager
import android.content.Context
import android.os.Build
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WidgetClockModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("WidgetClock")

    Function("setTimeline") { widget: String, entries: String ->
      WidgetClock.setTimeline(context, widget, entries)
    }

    Function("canAdd") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
    }

    Function("add") { widget: String ->
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        AppWidgetManager.getInstance(context)
          .requestPinAppWidget(WidgetClock.provider(context, widget), null, null)
    }
  }
}
