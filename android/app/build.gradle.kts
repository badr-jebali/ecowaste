plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
}

// API base URL baked into BuildConfig.API_BASE_URL.
// Override for a physical device on the local network, e.g.
//   gradlew.bat assembleDebug -PapiBaseUrl=http://192.168.1.20:5000/api/v1/
// or set the ECOWASTE_API_BASE_URL environment variable. Defaults to the Android emulator
// host alias (10.0.2.2). The repository's build-lan-apk.bat fills this in automatically.
val configuredApiBaseUrl: String = (
    providers.gradleProperty("apiBaseUrl").orNull
        ?: providers.environmentVariable("ECOWASTE_API_BASE_URL").orNull
        ?: "http://10.0.2.2:5000/api/v1/"
    ).trim().let { if (it.endsWith("/")) it else "$it/" }

require(configuredApiBaseUrl.startsWith("http://") || configuredApiBaseUrl.startsWith("https://")) {
    "apiBaseUrl must start with http:// or https:// (got: $configuredApiBaseUrl)"
}

android {
    namespace = "com.wasteplatform.citizen"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "com.wasteplatform.citizen"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Default: Android emulator loopback to the host machine. Override with -PapiBaseUrl=...
        // (used by the repository's build-lan-apk.bat for physical devices on the local network).
        buildConfigField("String", "API_BASE_URL", "\"$configuredApiBaseUrl\"")
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    packaging {
        resources {
            excludes += setOf("/META-INF/{AL2.0,LGPL2.1}", "META-INF/DEPENDENCIES")
        }
    }
}

dependencies {
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.lifecycle.runtime.compose)
    implementation(libs.androidx.lifecycle.viewmodel.compose)
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)
    implementation(libs.androidx.compose.material.icons.extended)

    implementation(libs.retrofit)
    implementation(libs.retrofit.converter.gson)
    implementation(libs.okhttp)
    implementation(libs.okhttp.logging)
    implementation(libs.gson)
    implementation(libs.kotlinx.coroutines.android)

    implementation(libs.coil.compose)
    implementation(libs.osmdroid.android)
    implementation(libs.androidx.security.crypto)

    testImplementation(libs.junit)
    debugImplementation(libs.androidx.compose.ui.tooling)
}
