package expo.modules.widgetpin

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import android.os.Bundle
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class WidgetPinModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("WidgetPin")

    AsyncFunction("requestPin") { widgetName: String, widthDp: Double, heightDp: Double ->
      val context = appContext.currentActivity ?: appContext.reactContext
        ?: throw IllegalStateException("Нет контекста, чтобы поставить виджет")
      val manager = AppWidgetManager.getInstance(context)
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O || !manager.isRequestPinAppWidgetSupported) {
        return@AsyncFunction false
      }
      val provider = ComponentName(context.packageName, "${context.packageName}.widget.$widgetName")
      val size = Bundle().apply {
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, widthDp.toInt())
        putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, heightDp.toInt())
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, widthDp.toInt())
        putInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, heightDp.toInt())
      }
      manager.requestPinAppWidget(provider, size, null)
    }
  }
}
