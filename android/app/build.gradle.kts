import java.util.Properties

plugins {
    id("com.android.application")
}

// Der Schlüssel liegt außerhalb des Projekts. Ohne ihn entsteht eine App mit dem Testschlüssel, die sich nicht über die veröffentlichte installieren lässt.
val key = Properties().apply {
    val file = File(System.getenv("SKYFIN_KEY") ?: "${System.getProperty("user.home")}/Android/skyfin-schluessel/key.properties")
    if (file.exists()) file.reader().use { load(it) }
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

    signingConfigs {
        if (key.isNotEmpty()) create("release") {
            storeFile = file(key.getProperty("storeFile"))
            storePassword = key.getProperty("storePassword")
            keyAlias = key.getProperty("keyAlias")
            keyPassword = key.getProperty("keyPassword")
        }
    }

    // „neu“ ist die veröffentlichte App „Skyfin“: Sie zeichnet selbst und lädt nur Daten. „klassisch“ zeigt die Weboberfläche und war der erste Versuch.
    flavorDimensions += "art"
    productFlavors {
        create("klassisch") {
            dimension = "art"
        }
        create("neu") {
            dimension = "art"
            applicationIdSuffix = ".tv"
            versionCode = 22
            versionName = "1.0.5"
        }
    }

    buildTypes {
        release {
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"))
            signingConfig = signingConfigs.findByName("release") ?: signingConfigs.getByName("debug")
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
