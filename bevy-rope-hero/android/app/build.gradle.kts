plugins {
    id("com.android.application")
}

android {
    namespace = "com.apexropehero.game"
    compileSdk = 35

    defaultConfig {
        applicationId = "com.apexropehero.game"
        minSdk = 26
        targetSdk = 35
        versionCode = 3
        versionName = "0.3.1"

        ndk {
            abiFilters.add("arm64-v8a")
        }
    }

    buildTypes {
        getByName("release") {
            // Debug-signed release APK: directly installable on any phone while enabling
            // R8 shrinking & stripping debug overhead so installed app size stays minimal.
            signingConfig = signingConfigs.getByName("debug")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    sourceSets {
        getByName("main") {
            assets.srcDirs("../../assets")
        }
    }

    buildFeatures {
        prefab = true
    }

    packaging {
        jniLibs {
            // Memory-map .so directly from base.apk instead of extracting a second 22MB copy on install
            useLegacyPackaging = false
        }
        resources {
            excludes += listOf(
                "META-INF/LICENSE*",
                "META-INF/NOTICE*",
                "META-INF/*.kotlin_module",
                "kotlin/**",
                "DebugProbesKt.bin"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.games:games-activity:3.0.5")
}
