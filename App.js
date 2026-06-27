import React from 'react'
import { StatusBar } from 'expo-status-bar'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import Forge from './src/Forge'

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <Forge athleteName="Alex" currentReadiness={24.86} currentDay={1} />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
