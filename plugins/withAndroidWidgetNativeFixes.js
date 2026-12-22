const { withAndroidManifest, withDangerousMod, withFinalizedMod } = require('expo/config-plugins');
const fs = require('fs');
const path = require('path');

const SIZE_MARKER = 'dmbWidgetSizeFallback';
const IMAGE_MARKER = 'dmbWidgetImageSafe';
const TEXT_MARKER = 'dmbWidgetTextTight';
const PROVIDER_MARKER = 'dmbWidgetSafeReceive';

const PROVIDER_CELLS = {
  widgetprovider_timercircular: { width: 2, height: 2, minWidth: '110dp', minHeight: '110dp' },
  widgetprovider_timerframe: { width: 2, height: 2, minWidth: '110dp', minHeight: '110dp' },
  widgetprovider_timerlinear: { width: 4, height: 1, minWidth: '250dp', minHeight: '40dp' },
  widgetprovider_timerdotgrid: { width: 4, height: 2, minWidth: '250dp', minHeight: '110dp' },
  widgetprovider_timerdotgridsmall: { width: 2, height: 2, minWidth: '110dp', minHeight: '110dp' },
  widgetprovider_timerdotgridtall: { width: 2, height: 4, minWidth: '110dp', minHeight: '250dp' },
  widgetprovider_holidaywidget: { width: 2, height: 2, minWidth: '110dp', minHeight: '110dp' },
  widgetprovider_holidaywidgetstrip: { width: 4, height: 1, minWidth: '250dp', minHeight: '40dp' },
  widgetprovider_statswidget: { width: 4, height: 2, minWidth: '250dp', minHeight: '110dp' },
  widgetprovider_statswidgettall: { width: 2, height: 4, minWidth: '110dp', minHeight: '250dp' },
  widgetprovider_statssolowidget: { width: 2, height: 2, minWidth: '110dp', minHeight: '110dp' },
};

function patchFile(filePath, marker, transform) {
  if (!fs.existsSync(filePath)) {
    return;
  }
  const source = fs.readFileSync(filePath, 'utf8');
  if (source.includes(marker)) {
    return;
  }
  const next = transform(source);
  if (next === source) {
    throw new Error(`Не удалось пропатчить ${filePath}: исходный текст не найден`);
  }
  fs.writeFileSync(filePath, next);
}

function patchWidgetSize(source) {
  const replacement = `    private static int getWidgetSizeInDp(Context context, int widgetId, String key) {
        // ${SIZE_MARKER}
        int size = AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId).getInt(key, 0);
        if (size > 0) {
            return size;
        }
        return 0;
    }`;
  if (source.includes('return 0;') && source.includes(SIZE_MARKER) && !source.includes('getAppWidgetInfo(widgetId)')) {
    return source;
  }
  const original = `    private static int getWidgetSizeInDp(Context context, int widgetId, String key) {
        return AppWidgetManager.getInstance(context).getAppWidgetOptions(widgetId).getInt(key, 0);
    }`;
  if (source.includes(original)) {
    return source.replace(original, replacement);
  }
  const oldFallback = /    private static int getWidgetSizeInDp\(Context context, int widgetId, String key\) \{[\s\S]*?\n    \}/;
  if (oldFallback.test(source)) {
    return source.replace(oldFallback, replacement);
  }
  return source;
}

function patchImageWidget(source) {
  if (source.includes(IMAGE_MARKER)) {
    return source;
  }
  return `package com.reactnativeandroidwidget.builder.widget;

import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.widget.ImageView;

import androidx.core.graphics.drawable.RoundedBitmapDrawable;
import androidx.core.graphics.drawable.RoundedBitmapDrawableFactory;

import com.facebook.react.bridge.ReactApplicationContext;
import com.facebook.react.bridge.ReadableMap;
import com.reactnativeandroidwidget.builder.widget.utils.ResourceUtils;

public class ImageWidget extends BaseWidget<ImageView> {
    public ImageWidget(ReactApplicationContext context, ReadableMap props) {
        super(context, props);
    }

    @Override
    protected ImageView createView() {
        ImageView imageView = new ImageView(appContext);
        imageView.setScaleType(ImageView.ScaleType.CENTER_CROP);
        return imageView;
    }

    @Override
    protected void applyProps() {
        // ${IMAGE_MARKER}
        int width = Math.max(1, dpToPx(props.getDouble("imageWidth")));
        int height = Math.max(1, dpToPx(props.getDouble("imageHeight")));
        if (!props.hasKey("image") || props.getMap("image") == null) {
            return;
        }
        Bitmap bitmapFromURL = getBitmapFromURL(props.getMap("image").getString("uri"), width, height);
        if (bitmapFromURL == null) {
            return;
        }

        RoundedBitmapDrawable bitmapDrawable =
            RoundedBitmapDrawableFactory.create(appContext.getResources(), bitmapFromURL);

        if (props.hasKey("radius")) {
            bitmapDrawable.setCornerRadius(dpToPx(props.getDouble("radius")));
        }

        view.setImageDrawable(bitmapDrawable);
    }

    private Bitmap getBitmapFromURL(String src, int width, int height) {
        try {
            Bitmap bitmap = decodeSampledBitmap(src, width, height);
            if (bitmap == null) {
                return null;
            }
            if (bitmap.getWidth() == width && bitmap.getHeight() == height) {
                return bitmap;
            }
            return Bitmap.createScaledBitmap(bitmap, width, height, true);
        } catch (Exception e) {
            e.printStackTrace();
            return null;
        }
    }

    private Bitmap decodeSampledBitmap(String src, int reqWidth, int reqHeight) throws Exception {
        if (src != null && src.startsWith("file://")) {
            String path = src.replaceFirst("file://", "");
            BitmapFactory.Options bounds = new BitmapFactory.Options();
            bounds.inJustDecodeBounds = true;
            BitmapFactory.decodeFile(path, bounds);
            BitmapFactory.Options opts = new BitmapFactory.Options();
            opts.inSampleSize = sampleSize(bounds.outWidth, bounds.outHeight, reqWidth, reqHeight);
            return BitmapFactory.decodeFile(path, opts);
        }
        return ResourceUtils.getBitmap(appContext, src);
    }

    private int sampleSize(int width, int height, int reqWidth, int reqHeight) {
        int sample = 1;
        if (height > reqHeight || width > reqWidth) {
            int halfHeight = height / 2;
            int halfWidth = width / 2;
            while ((halfHeight / sample) >= reqHeight && (halfWidth / sample) >= reqWidth) {
                sample *= 2;
            }
        }
        return Math.max(1, sample);
    }
}
`;
}

function patchTextWidget(source) {
  if (source.includes(TEXT_MARKER)) {
    return source;
  }
  const needle = `        view.setText(getString("text", ""));
        view.setTextSize(getFontSizeUnit(), getFontSize());
        view.setTextColor(Color.parseColor(getString("color", "#000000")));`;
  if (!source.includes(needle)) {
    return source;
  }
  return source.replace(
    needle,
    `        view.setText(getString("text", ""));
        view.setTextSize(getFontSizeUnit(), getFontSize());
        view.setTextColor(Color.parseColor(getString("color", "#000000")));
        // ${TEXT_MARKER}
        view.setIncludeFontPadding(false);`,
  );
}

function patchProviderReceive(source) {
  let next = source;
  const needle = `        if (!incomingIntent.getAction().startsWith(context.getPackageName() + ".WIDGET")) {
            return;
        }`;
  if (next.includes(needle)) {
    next = next.replace(
      needle,
      `        // ${PROVIDER_MARKER}
        if (incomingIntent.getAction() == null
            || !incomingIntent.getAction().startsWith(context.getPackageName() + ".WIDGET")) {
            return;
        }`,
    );
  }
  const clickNeedle = `        switch (incomingIntent.getStringExtra("clickAction")) {`;
  if (next.includes(clickNeedle) && !next.includes('dmbWidgetSafeClick')) {
    next = next.replace(
      clickNeedle,
      `        // dmbWidgetSafeClick
        String clickAction = incomingIntent.getStringExtra("clickAction");
        if (clickAction == null) {
            handleWidgetClick(context, incomingIntent, widgetId);
            return;
        }
        switch (clickAction) {`,
    );
  }
  return next;
}

function lockProviderXml(projectRoot, fileName, spec) {
  const xmlPath = path.join(projectRoot, 'android/app/src/main/res/xml', `${fileName}.xml`);
  if (!fs.existsSync(xmlPath)) {
    return;
  }
  let xml = fs.readFileSync(xmlPath, 'utf8');
  xml = xml.replace(/android:minWidth="[^"]+"/, `android:minWidth="${spec.minWidth}"`);
  xml = xml.replace(/android:minHeight="[^"]+"/, `android:minHeight="${spec.minHeight}"`);
  xml = xml.replace(/android:resizeMode="[^"]+"/, 'android:resizeMode="none"');
  if (!xml.includes('android:maxResizeWidth')) {
    xml = xml.replace(
      /android:minHeight="[^"]+"/,
      (match) => `${match}\n    android:maxResizeWidth="${spec.minWidth}"`,
    );
  } else {
    xml = xml.replace(/android:maxResizeWidth="[^"]+"/, `android:maxResizeWidth="${spec.minWidth}"`);
  }
  if (!xml.includes('android:maxResizeHeight')) {
    xml = xml.replace(
      /android:minHeight="[^"]+"/,
      (match) => `${match}\n    android:maxResizeHeight="${spec.minHeight}"`,
    );
  } else {
    xml = xml.replace(/android:maxResizeHeight="[^"]+"/, `android:maxResizeHeight="${spec.minHeight}"`);
  }
  const extras = [
    ['minResizeWidth', spec.minWidth],
    ['minResizeHeight', spec.minHeight],
    ['targetCellWidth', String(spec.width)],
    ['targetCellHeight', String(spec.height)],
  ];
  for (const [attr, value] of extras) {
    const pattern = new RegExp(`android:${attr}="[^"]+"`);
    if (pattern.test(xml)) {
      xml = xml.replace(pattern, `android:${attr}="${value}"`);
    } else {
      xml = xml.replace(/android:minHeight="[^"]+"/, (match) => `${match}\n    android:${attr}="${value}"`);
    }
  }
  fs.writeFileSync(xmlPath, xml);
}

function writeDateReceiver(projectRoot, packageName) {
  if (!packageName) {
    return;
  }
  const dir = path.join(projectRoot, 'android/app/src/main/java', ...packageName.split('.'), 'widget');
  if (!fs.existsSync(path.join(projectRoot, 'android'))) {
    return;
  }
  fs.mkdirSync(dir, { recursive: true });
  const filePath = path.join(dir, 'WidgetDateChangeReceiver.java');
  fs.writeFileSync(
    filePath,
    `package ${packageName}.widget;

import android.appwidget.AppWidgetManager;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;

public class WidgetDateChangeReceiver extends BroadcastReceiver {
    private static final String[] PROVIDERS = new String[] {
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
        "StatsSoloWidget"
    };

    @Override
    public void onReceive(Context context, Intent intent) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        for (String name : PROVIDERS) {
            ComponentName provider = new ComponentName(context, context.getPackageName() + ".widget." + name);
            int[] ids = manager.getAppWidgetIds(provider);
            if (ids.length == 0) {
                continue;
            }
            try {
                Intent update = new Intent(context, Class.forName(context.getPackageName() + ".widget." + name));
                update.setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE);
                update.putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids);
                context.sendBroadcast(update);
            } catch (ClassNotFoundException ignored) {
            }
        }
    }
}
`,
  );
}

function applyAndroidWidgetNativeFixes(projectRoot) {
  const widgetRoot = path.join(
    projectRoot,
    'node_modules/react-native-android-widget/android/src/main/java/com/reactnativeandroidwidget',
  );
  const sizePath = path.join(widgetRoot, 'RNWidgetUtil.java');
  if (fs.existsSync(sizePath)) {
    const sizeSource = fs.readFileSync(sizePath, 'utf8');
    const patchedSize = patchWidgetSize(sizeSource);
    if (patchedSize === sizeSource && !sizeSource.includes('return 0;')) {
      throw new Error(`Не удалось пропатчить ${sizePath}: исходный текст не найден`);
    }
    if (patchedSize !== sizeSource) {
      fs.writeFileSync(sizePath, patchedSize);
    }
  }
  const imagePath = path.join(widgetRoot, 'builder/widget/ImageWidget.java');
  if (fs.existsSync(imagePath)) {
    const imageSource = fs.readFileSync(imagePath, 'utf8');
    if (!imageSource.includes(IMAGE_MARKER)) {
      fs.writeFileSync(imagePath, patchImageWidget(imageSource));
    }
  }
  const textPath = path.join(widgetRoot, 'builder/widget/TextWidget.java');
  if (fs.existsSync(textPath)) {
    const textSource = fs.readFileSync(textPath, 'utf8');
    const patchedText = patchTextWidget(textSource);
    if (patchedText === textSource && !textSource.includes(TEXT_MARKER)) {
      throw new Error(`Не удалось пропатчить ${textPath}: исходный текст не найден`);
    }
    if (patchedText !== textSource) {
      fs.writeFileSync(textPath, patchedText);
    }
  }
  const providerPath = path.join(widgetRoot, 'RNWidgetProvider.java');
  if (fs.existsSync(providerPath)) {
    const providerSource = fs.readFileSync(providerPath, 'utf8');
    const patchedProvider = patchProviderReceive(providerSource);
    if (
      patchedProvider === providerSource &&
      (!providerSource.includes(PROVIDER_MARKER) || !providerSource.includes('dmbWidgetSafeClick'))
    ) {
      throw new Error(`Не удалось пропатчить ${providerPath}: исходный текст не найден`);
    }
    if (patchedProvider !== providerSource) {
      fs.writeFileSync(providerPath, patchedProvider);
    }
  }
  for (const [fileName, spec] of Object.entries(PROVIDER_CELLS)) {
    lockProviderXml(projectRoot, fileName, spec);
  }
}

function withAndroidWidgetNativeFixes(config) {
  const withNativeFixes = withDangerousMod(config, [
    'android',
    async (modConfig) => {
      applyAndroidWidgetNativeFixes(modConfig.modRequest.projectRoot);
      writeDateReceiver(modConfig.modRequest.projectRoot, modConfig.android?.package);
      return modConfig;
    },
  ]);
  const withReceiver = withAndroidManifest(withNativeFixes, (modConfig) => {
    const manifest = modConfig.modResults;
    const app = manifest.manifest.application?.[0];
    if (!app) {
      return modConfig;
    }
    app.receiver = app.receiver ?? [];
    const already = app.receiver.some(
      (item) => item.$?.['android:name'] === '.widget.WidgetDateChangeReceiver',
    );
    if (!already) {
      app.receiver.push({
        $: {
          'android:name': '.widget.WidgetDateChangeReceiver',
          'android:exported': 'false',
        },
        'intent-filter': [
          {
            action: [
              { $: { 'android:name': 'android.intent.action.DATE_CHANGED' } },
              { $: { 'android:name': 'android.intent.action.TIME_SET' } },
              { $: { 'android:name': 'android.intent.action.TIMEZONE_CHANGED' } },
            ],
          },
        ],
      });
    }
    return modConfig;
  });
  return withFinalizedMod(withReceiver, [
    'android',
    async (modConfig) => {
      applyAndroidWidgetNativeFixes(modConfig.modRequest.projectRoot);
      writeDateReceiver(modConfig.modRequest.projectRoot, modConfig.android?.package);
      return modConfig;
    },
  ]);
}

module.exports = withAndroidWidgetNativeFixes;
module.exports.applyAndroidWidgetNativeFixes = applyAndroidWidgetNativeFixes;
