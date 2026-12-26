package com.wasteplatform.citizen

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.wasteplatform.citizen.ui.AppRoot
import com.wasteplatform.citizen.ui.components.LocalNetworkGate
import com.wasteplatform.citizen.ui.theme.EcoWasteTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            EcoWasteTheme {
                // Android 17+ local network permission is requested here, before AppRoot can
                // start the splash session check or any other API call.
                LocalNetworkGate {
                    AppRoot()
                }
            }
        }
    }
}
