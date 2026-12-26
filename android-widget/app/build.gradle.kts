import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val localProps = Properties().apply {
    val f = rootProject.file("local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}

val defaultWidgetApiUrl = localProps.getProperty(
    "WIDGET_API_URL",
    "https://your-dashboard.vercel.app/api/widget"
)
val defaultDashboardUrl = localProps.getProperty(
    "DASHBOARD_URL",
    "https://your-dashboard.vercel.app"
)

android {
    namespace = "com.agenticos.quotawidget"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.agenticos.quotawidget"
        minSdk = 28
        targetSdk = 35
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "WIDGET_API_URL", "\"$defaultWidgetApiUrl\"")
        buildConfigField("String", "DASHBOARD_URL", "\"$defaultDashboardUrl\"")
    }

    buildFeatures {
        buildConfig = true
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("debug")
        }
        debug {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.work:work-runtime-ktx:2.10.0")
    implementation("androidx.browser:browser:1.8.0")
}
