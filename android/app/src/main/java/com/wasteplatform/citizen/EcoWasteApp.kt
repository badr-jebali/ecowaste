package com.wasteplatform.citizen

import android.app.Application
import com.wasteplatform.citizen.di.AppContainer
import org.osmdroid.config.Configuration
import java.io.File

class EcoWasteApp : Application() {

    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()

        // osmdroid configuration MUST happen before any MapView is created.
        val basePath = File(cacheDir, "osmdroid").apply { mkdirs() }
        val tileCache = File(basePath, "tiles").apply { mkdirs() }
        Configuration.getInstance().userAgentValue = packageName
        Configuration.getInstance().osmdroidBasePath = basePath
        Configuration.getInstance().osmdroidTileCache = tileCache

        container = AppContainer(this)
    }
}
