import fs from 'node:fs';
import path from 'node:path';

const targetApi = Number(process.env.ANDROID_TARGET_API || '35');
const minApi = Number(process.env.ANDROID_MIN_API || '24');
const appVersionName = process.env.APP_VERSION_NAME || '1.0.0';
const appVersionCode = Number(process.env.APP_VERSION_CODE || '1');

const rootDir = process.cwd();
const androidDir = path.join(rootDir, 'android');

if (!fs.existsSync(androidDir)) {
  console.error('Folder android/ tidak ditemukan. Jalankan "npx cap add android" terlebih dahulu.');
  process.exit(1);
}

// 1. Update android/variables.gradle without downgrading required compileSdkVersion
const varsPath = path.join(androidDir, 'variables.gradle');
if (fs.existsSync(varsPath)) {
  let vars = fs.readFileSync(varsPath, 'utf8');
  const existingCompile = Number((vars.match(/compileSdkVersion\s*=\s*(\d+)/) || [])[1] || targetApi);
  const safeCompile = Math.max(existingCompile, targetApi);
  vars = vars.replace(/minSdkVersion\s*=\s*\d+/g, `minSdkVersion = ${minApi}`);
  vars = vars.replace(/compileSdkVersion\s*=\s*\d+/g, `compileSdkVersion = ${safeCompile}`);
  vars = vars.replace(/targetSdkVersion\s*=\s*\d+/g, `targetSdkVersion = ${targetApi}`);
  fs.writeFileSync(varsPath, vars, 'utf8');
  console.log(`Updated variables.gradle -> minSdk=${minApi}, compileSdk=${safeCompile}, targetSdk=${targetApi}`);
}

// 2. Update android/app/build.gradle version metadata safely
const appGradlePath = path.join(androidDir, 'app', 'build.gradle');
if (fs.existsSync(appGradlePath)) {
  let gradle = fs.readFileSync(appGradlePath, 'utf8');
  gradle = gradle.replace(/versionCode\s+\d+/, `versionCode ${appVersionCode}`);
  gradle = gradle.replace(/versionName\s+"[^"]*"/, `versionName "${appVersionName}"`);
  gradle = gradle.replace(/minSdk\s+\d+/, `minSdk ${minApi}`);
  fs.writeFileSync(appGradlePath, gradle, 'utf8');
  console.log(`Updated app/build.gradle -> v${appVersionName} (${appVersionCode})`);
}

// 3. Patch AndroidManifest.xml for landscape edge-to-edge fullscreen, notch & WebGL hardware acceleration
const manifestPath = path.join(androidDir, 'app', 'src', 'main', 'AndroidManifest.xml');
if (fs.existsSync(manifestPath)) {
  let manifest = fs.readFileSync(manifestPath, 'utf8');

  const permissions = [
    'android.permission.INTERNET',
    'android.permission.ACCESS_NETWORK_STATE',
    'android.permission.VIBRATE',
  ];
  for (const perm of permissions) {
    if (!manifest.includes(perm)) {
      manifest = manifest.replace(
        '</manifest>',
        `    <uses-permission android:name="${perm}" />\n</manifest>`
      );
    }
  }

  if (!manifest.includes('android:hardwareAccelerated=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:hardwareAccelerated="true"'
    );
  }
  if (!manifest.includes('android:largeHeap=')) {
    manifest = manifest.replace(
      '<application',
      '<application\n        android:largeHeap="true"'
    );
  }
  if (!manifest.includes('android.notch_support')) {
    manifest = manifest.replace(
      '</application>',
      '        <meta-data android:name="android.notch_support" android:value="true" />\n        <meta-data android:name="android.max_aspect" android:value="2.4" />\n    </application>'
    );
  }

  // Ensure sensorLandscape + full configChanges so screen never reloads on orientation flip
  if (!manifest.includes('android:screenOrientation=')) {
    manifest = manifest.replace(
      /(android:name="[^"]*MainActivity")/,
      '$1\n            android:screenOrientation="sensorLandscape"\n            android:resizeableActivity="true"'
    );
  } else {
    manifest = manifest.replace(
      /android:screenOrientation="[^"]*"/,
      'android:screenOrientation="sensorLandscape"'
    );
  }

  const desiredConfigChanges =
    'orientation|keyboardHidden|keyboard|screenSize|locale|smallestScreenSize|screenLayout|uiMode|navigation|density';
  if (manifest.includes('android:configChanges=')) {
    manifest = manifest.replace(
      /android:configChanges="[^"]*"/,
      `android:configChanges="${desiredConfigChanges}"`
    );
  } else {
    manifest = manifest.replace(
      /(android:name="[^"]*MainActivity")/,
      `$1\n            android:configChanges="${desiredConfigChanges}"`
    );
  }

  fs.writeFileSync(manifestPath, manifest, 'utf8');
  console.log('Patched AndroidManifest.xml (sensorLandscape, notch_support, hardwareAccelerated, configChanges).');
}

// 4. Patch MainActivity.java for true edge-to-edge fullscreen (notch shortEdges + keep screen on + audio autoplay)
function findMainActivity(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const found = findMainActivity(full);
      if (found) return found;
    } else if (entry.name === 'MainActivity.java') {
      return full;
    }
  }
  return null;
}

const mainJavaPath = findMainActivity(path.join(androidDir, 'app', 'src', 'main', 'java'));
if (mainJavaPath) {
  let pkg = 'com.spiderme.com';
  const orig = fs.readFileSync(mainJavaPath, 'utf8');
  const m = orig.match(/package\s+([a-zA-Z0-9_.]+);/);
  if (m) pkg = m[1];

  const mainJava = `package ${pkg};

import android.graphics.Color;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.WebSettings;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        applyImmersiveFullscreen();
        if (this.bridge != null && this.bridge.getWebView() != null) {
            this.bridge.getWebView().setBackgroundColor(Color.parseColor("#080C16"));
            WebSettings settings = this.bridge.getWebView().getSettings();
            settings.setDomStorageEnabled(true);
            settings.setMediaPlaybackRequiresUserGesture(false);
            settings.setDatabaseEnabled(true);
            settings.setUseWideViewPort(true);
            settings.setLoadWithOverviewMode(true);
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        applyImmersiveFullscreen();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveFullscreen();
        }
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveFullscreen() {
        Window window = getWindow();
        if (window == null) return;

        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        window.addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            WindowManager.LayoutParams lp = window.getAttributes();
            lp.layoutInDisplayCutoutMode =
                WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
            window.setAttributes(lp);
        }

        WindowCompat.setDecorFitsSystemWindows(window, false);
        window.setStatusBarColor(Color.TRANSPARENT);
        window.setNavigationBarColor(Color.TRANSPARENT);

        View decorView = window.getDecorView();
        WindowInsetsControllerCompat controller =
            WindowCompat.getInsetsController(window, decorView);
        if (controller != null) {
            controller.hide(WindowInsetsCompat.Type.systemBars());
            controller.setSystemBarsBehavior(
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            );
        }

        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
            decorView.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
            );
        }
    }
}
`;
  fs.writeFileSync(mainJavaPath, mainJava, 'utf8');
  console.log(`Updated ${path.relative(rootDir, mainJavaPath)} (edge-to-edge cutout + immersive fullscreen + keep screen on).`);
}

// 5. Force APK launcher display name & true fullscreen styles.xml (base + API 28+ cutout shortEdges)
const resDir = path.join(androidDir, 'app', 'src', 'main', 'res');
const stringsPath = path.join(resDir, 'values', 'strings.xml');
if (fs.existsSync(stringsPath)) {
  const stringsXml = `<?xml version='1.0' encoding='utf-8'?>
<resources>
    <string name="app_name">Spiderme</string>
    <string name="title_activity_main">Spiderme</string>
    <string name="package_name">com.spiderme.com</string>
    <string name="custom_url_scheme">com.spiderme.com</string>
</resources>
`;
  fs.writeFileSync(stringsPath, stringsXml, 'utf8');
  console.log('Updated strings.xml -> Spiderme');
}

const stylesPath = path.join(resDir, 'values', 'styles.xml');
fs.mkdirSync(path.dirname(stylesPath), { recursive: true });
fs.writeFileSync(
  stylesPath,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme" parent="Theme.AppCompat.NoActionBar">
        <item name="colorPrimary">#081128</item>
        <item name="colorPrimaryDark">#04070E</item>
        <item name="colorAccent">#EF4444</item>
        <item name="android:windowBackground">@android:color/black</item>
    </style>

    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:windowBackground">@android:color/black</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="AppTheme.NoActionBar">
        <item name="android:windowFullscreen">true</item>
        <item name="android:background">@drawable/splash</item>
    </style>
</resources>
`,
  'utf8'
);

const stylesV28Path = path.join(resDir, 'values-v28', 'styles.xml');
fs.mkdirSync(path.dirname(stylesV28Path), { recursive: true });
fs.writeFileSync(
  stylesV28Path,
  `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="AppTheme.NoActionBar" parent="Theme.AppCompat.DayNight.NoActionBar">
        <item name="windowActionBar">false</item>
        <item name="windowNoTitle">true</item>
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowContentOverlay">@null</item>
        <item name="android:windowBackground">@android:color/black</item>
        <item name="android:statusBarColor">@android:color/transparent</item>
        <item name="android:navigationBarColor">@android:color/transparent</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
    </style>

    <style name="AppTheme.NoActionBarLaunch" parent="AppTheme.NoActionBar">
        <item name="android:windowFullscreen">true</item>
        <item name="android:windowLayoutInDisplayCutoutMode">shortEdges</item>
        <item name="android:background">@drawable/splash</item>
    </style>
</resources>
`,
  'utf8'
);
console.log('Updated values/styles.xml and values-v28/styles.xml (fullscreen + cutout shortEdges).');

// Set adaptive icon background to deep Spiderme navy
const bgColorPath = path.join(resDir, 'values', 'ic_launcher_background.xml');
fs.mkdirSync(path.dirname(bgColorPath), { recursive: true });
fs.writeFileSync(
  bgColorPath,
  `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">#081128</color>\n</resources>\n`,
  'utf8'
);

// 6. Copy Spiderme launcher icons from public/pwa-512x512.png into mipmap-* folders
const iconSrc = path.join(rootDir, 'public', 'pwa-512x512.png');
if (fs.existsSync(resDir) && fs.existsSync(iconSrc)) {
  const mipmapDirs = fs
    .readdirSync(resDir)
    .filter((d) => d.startsWith('mipmap-') && !d.includes('anydpi'));
  for (const dir of mipmapDirs) {
    const targetDir = path.join(resDir, dir);
    fs.copyFileSync(iconSrc, path.join(targetDir, 'ic_launcher.png'));
    fs.copyFileSync(iconSrc, path.join(targetDir, 'ic_launcher_round.png'));
    fs.copyFileSync(iconSrc, path.join(targetDir, 'ic_launcher_foreground.png'));
  }
  console.log(`Copied Spiderme launcher icon to ${mipmapDirs.length} mipmap folders.`);
}

// 7. Force stable gradle-8.10.2-bin.zip in gradle-wrapper.properties to prevent CI download failures
const gradleWrapperPath = path.join(androidDir, 'gradle', 'wrapper', 'gradle-wrapper.properties');
if (fs.existsSync(gradleWrapperPath)) {
  let gwp = fs.readFileSync(gradleWrapperPath, 'utf8');
  gwp = gwp.replace(/distributionUrl=.*/, 'distributionUrl=https\\://services.gradle.org/distributions/gradle-8.10.2-bin.zip');
  fs.writeFileSync(gradleWrapperPath, gwp, 'utf8');
  console.log('Forced stable gradle-8.10.2-bin.zip in gradle-wrapper.properties.');
}

