const { withDangerousMod, withFinalizedMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SIZE_MARKER = 'dmbWidgetSizeFallback';
const IMAGE_MARKER = 'dmbWidgetNullBitmap';

function patchFile(filePath, marker, transform) {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const source = fs.readFileSync(filePath, 'utf8');
  if (source.includes(marker)) {
    return;
  }
  const next = transform(source);
  if (next !== source) {
    fs.writeFileSync(filePath, next);
  }
}

function patchWidgetSize(source) {
  const needle = `    private static int getWidgetSizeInDp(Context context, int widgetId, String key) {
        return AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId).getInt(key, 0);
    }`;
  if (!source.includes(needle)) {
    return source;
  }
  const replacement = `    private static int getWidgetSizeInDp(Context context, int widgetId, String key) {
        // ${SIZE_MARKER}
        int size = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId).getInt(key, 0);
        if (size > 0) {
            return size;
        }
        android.appwidget.AppWidgetProviderInfo info =
            AppWidgetManager.getInstance(context).getAppWidgetInfo(widgetId);
        if (info == null) {
            return 0;
        }
        boolean width = AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH.equals(key)
            || AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH.equals(key);
        int px = width ? info.minWidth : info.minHeight;
        if (px <= 0) {
            return 0;
        }
        return Math.max(1, Math.round(px / context.getResources().getDisplayMetrics().density));
    }`;
  return source.replace(needle, replacement);
}

function patchImageWidget(source) {
  const needle = `        Bitmap bitmapFromURL = getBitmapFromURL(props.getMap("image").getString("uri"),
            dpToPx(props.getDouble("imageWidth")),
            dpToPx(props.getDouble("imageHeight"))
        );

        RoundedBitmapDrawable bitmapDrawable =
            RoundedBitmapDrawableFactory.create(appContext.getResources(), bitmapFromURL);`;
  if (!source.includes(needle)) {
    return source;
  }
  const replacement = `        Bitmap bitmapFromURL = getBitmapFromURL(props.getMap("image").getString("uri"),
            dpToPx(props.getDouble("imageWidth")),
            dpToPx(props.getDouble("imageHeight"))
        );
        // ${IMAGE_MARKER}
        if (bitmapFromURL == null) {
            return;
        }

        RoundedBitmapDrawable bitmapDrawable =
            RoundedBitmapDrawableFactory.create(appContext.getResources(), bitmapFromURL);`;
  return source.replace(needle, replacement);
}

function patchDotGridProviderXml(projectRoot) {
  const xmlPath = path.join(
    projectRoot,
    'android/app/src/main/res/xml/widgetprovider_timerdotgrid.xml',
  );
  if (!fs.existsSync(xmlPath)) {
    return;
  }
  let xml = fs.readFileSync(xmlPath, 'utf8');
  if (xml.includes('android:minResizeWidth')) {
    return;
  }
  xml = xml.replace(
    /android:minHeight="[^"]+"/,
    (match) =>
      `${match}\n    android:minResizeWidth="110dp"\n    android:minResizeHeight="110dp"\n    android:targetCellWidth="4"\n    android:targetCellHeight="2"`,
  );
  fs.writeFileSync(xmlPath, xml);
}

function patchHolidayProviderXml(projectRoot, fileName, cells) {
  const xmlPath = path.join(projectRoot, 'android/app/src/main/res/xml', fileName);
  if (!fs.existsSync(xmlPath)) {
    return;
  }
  let xml = fs.readFileSync(xmlPath, 'utf8');
  if (xml.includes('android:targetCellWidth')) {
    return;
  }
  xml = xml.replace(
    /android:minHeight="[^"]+"/,
    (match) =>
      `${match}\n    android:targetCellWidth="${cells.width}"\n    android:targetCellHeight="${cells.height}"`,
  );
  fs.writeFileSync(xmlPath, xml);
}

function applyAndroidWidgetNativeFixes(projectRoot) {
  const widgetRoot = path.join(
    projectRoot,
    'node_modules/react-native-android-widget/android/src/main/java/com/reactnativeandroidwidget',
  );
  patchFile(path.join(widgetRoot, 'RNWidgetUtil.java'), SIZE_MARKER, patchWidgetSize);
  patchFile(
    path.join(widgetRoot, 'builder/widget/ImageWidget.java'),
    IMAGE_MARKER,
    patchImageWidget,
  );
  patchDotGridProviderXml(projectRoot);
  patchHolidayProviderXml(projectRoot, 'widgetprovider_holidaywidget.xml', { width: 2, height: 2 });
  patchHolidayProviderXml(projectRoot, 'widgetprovider_holidaywidgetstrip.xml', { width: 4, height: 1 });
  patchHolidayProviderXml(projectRoot, 'widgetprovider_statswidget.xml', { width: 4, height: 2 });
  patchHolidayProviderXml(projectRoot, 'widgetprovider_statswidgettall.xml', { width: 2, height: 4 });
  patchHolidayProviderXml(projectRoot, 'widgetprovider_statssolowidget.xml', { width: 2, height: 2 });
}

function withAndroidWidgetNativeFixes(config) {
  const withNativeFixes = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      applyAndroidWidgetNativeFixes(modConfig.modRequest.projectRoot);
      return modConfig;
    },
  ]);
  return withFinalizedMod(withNativeFixes, [
    'android',
    async (modConfig) => {
      patchDotGridProviderXml(modConfig.modRequest.projectRoot);
      patchHolidayProviderXml(modConfig.modRequest.projectRoot, 'widgetprovider_holidaywidget.xml', {
        width: 2,
        height: 2,
      });
      patchHolidayProviderXml(modConfig.modRequest.projectRoot, 'widgetprovider_holidaywidgetstrip.xml', {
        width: 4,
        height: 1,
      });
      patchHolidayProviderXml(modConfig.modRequest.projectRoot, 'widgetprovider_statswidget.xml', {
        width: 4,
        height: 2,
      });
      patchHolidayProviderXml(modConfig.modRequest.projectRoot, 'widgetprovider_statswidgettall.xml', {
        width: 2,
        height: 4,
      });
      patchHolidayProviderXml(modConfig.modRequest.projectRoot, 'widgetprovider_statssolowidget.xml', {
        width: 2,
        height: 2,
      });
      return modConfig;
    },
  ]);
}

module.exports = withAndroidWidgetNativeFixes;
module.exports.applyAndroidWidgetNativeFixes = applyAndroidWidgetNativeFixes;
