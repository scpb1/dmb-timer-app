package expo.modules.widgetpin

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WidgetPinModule : Module() {
  private val allowedWidgets = setOf(
    "TimerCircular",
    "TimerFrame",
    "TimerLinear",
    "TimerDotGrid",
    "TimerDotGridSmall",
    "TimerDotGridTall",
    "HolidayWidget",
    "HolidayWidgetStrip",
    "StatsWidget",
    "StatsWidgetTall",
    "StatsSoloWidget",
  )

  private val allowedSizes = setOf(
    "110x110",
    "250x40",
    "250x110",
    "110x250",
  )

  override fun definition() = ModuleDefinition {
    Name("WidgetPin")

    AsyncFunction("requestPin") { widgetName: String, widthDp: Double, heightDp: Double ->
      val activity = appContext.currentActivity
        ?: throw IllegalStateException("Нет экрана, чтобы поставить виджет")
      if (!allowedWidgets.contains(widgetName)) {
        return@AsyncFunction false
      }
      val width = widthDp.toInt()
      val height = heightDp.toInt()
      if (!allowedSizes.contains("${width}x${height}")) {
        return@AsyncFunction false
      }
      val manager = AppWidgetManager.getInstance(activity)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !manager.isRequestPinAppWidgetSupported) {
        return@AsyncFunction false
      }
      val provider = ComponentName(activity.packageName, "${activity.packageName}.widget.$widgetName")
      val installed = manager.installedProviders.any { info ->
        info.provider == provider
      }
      if (!installed) {
        return@AsyncFunction false
      }
      val size = Bundle().apply {
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, width)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, height)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, width)
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, height)
      }
      manager.requestPinAppWidget(provider, size, null)
    }
  }
}
