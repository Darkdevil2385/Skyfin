plugins {
    id("com.android.application")
}

android {
    namespace = "io.github.darkdevil2385.skyfin"
    compileSdk = 36

    defaultConfig {
        applicationId = "io.github.darkdevil2385.skyfin"
        minSdk = 23
        targetSdk = 36
        versionCode = 2
        versionName = "0.2.0"
    }

    // „klassisch“ zeigt die Weboberfläche, „neu“ zeichnet selbst und lädt nur noch Daten. Beide lassen sich nebeneinander installieren.
    flavorDimensions += "art"
    productFlavors {
        create("klassisch") {
            dimension = "art"
        }
        create("neu") {
            dimension = "art"
            applicationIdSuffix = ".neu"
            versionCode = 18
            versionName = "0.15.1"
        }
    }

    buildTypes {
        release {
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            // Prototyp: mit dem Testschlüssel dieses Rechners signiert. Vor einer Veröffentlichung braucht es einen eigenen.
            signingConfig = signingConfigs.getByName("debug")
        }
    }

    buildFeatures {
        buildConfig = true
    }
}

androidComponents {
    beforeVariants(selector().withFlavor("art" to "neu").withBuildType("release")) { it.isMinifyEnabled = true; it.shrinkResources = true }
}

dependencies {
    val media3 = "1.11.1"
    implementation("androidx.media3:media3-exoplayer:$media3")
    implementation("androidx.media3:media3-exoplayer-hls:$media3")
    implementation("androidx.media3:media3-ui:$media3")
    implementation("androidx.webkit:webkit:1.14.0")

    // Listen, die für die Fernbedienung gemacht sind; QR-Code; schneller erster Start
    "neuImplementation"("androidx.leanback:leanback:1.2.0")
    "neuImplementation"("com.google.zxing:core:3.5.3")
    "neuImplementation"("androidx.profileinstaller:profileinstaller:1.4.1")
}
