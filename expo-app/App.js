import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  BackHandler,
  NativeModules,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as Location from 'expo-location';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { WebView } from 'react-native-webview';

// Automatically detects your PC's Wi-Fi IP from Expo Go's Metro URL,
// falling back to 192.168.1.7 if unavailable.
function getDefaultAppUrl() {
  const scriptURL = NativeModules?.SourceCode?.scriptURL;
  if (typeof scriptURL === 'string') {
    const match = scriptURL.match(/^https?:\/\/([^:/]+)/);
    if (match && match[1] && match[1] !== 'localhost' && match[1] !== '127.0.0.1') {
      return `http://${match[1]}:5173`;
    }
  }
  return 'http://192.168.1.7:5173';
}

// Bridges native Expo GPS into browser navigator.geolocation so GPS works over LAN http://
const GEOLOCATION_BRIDGE_JS = `
(function () {
  var nextId = 1;
  var watchers = {};
  var oneShots = [];
  window.__expoLastPos = null;

  function notifyAll(pos) {
    window.__expoLastPos = pos;
    Object.keys(watchers).forEach(function (id) {
      try { watchers[id].success(pos); } catch (e) {}
    });
    while (oneShots.length > 0) {
      var cb = oneShots.shift();
      try { cb.success(pos); } catch (e) {}
    }
  }

  function notifyError(err) {
    Object.keys(watchers).forEach(function (id) {
      try { if (watchers[id].error) watchers[id].error(err); } catch (e) {}
    });
    while (oneShots.length > 0) {
      var cb = oneShots.shift();
      try { if (cb.error) cb.error(err); } catch (e) {}
    }
  }

  window.__expoReceiveLocation = notifyAll;
  window.__expoReceiveLocationError = notifyError;

  var geoShim = {
    getCurrentPosition: function (success, error) {
      if (window.__expoLastPos) {
        setTimeout(function () { success(window.__expoLastPos); }, 0);
        return;
      }
      oneShots.push({ success: success, error: error });
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'REQUEST_GEO' }));
      } catch (e) {}
    },
    watchPosition: function (success, error) {
      var id = nextId++;
      watchers[id] = { success: success, error: error };
      if (window.__expoLastPos) {
        setTimeout(function () { success(window.__expoLastPos); }, 0);
      }
      try {
        window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'REQUEST_GEO' }));
      } catch (e) {}
      return id;
    },
    clearWatch: function (id) {
      delete watchers[id];
    }
  };

  try {
    Object.defineProperty(navigator, 'geolocation', {
      value: geoShim,
      configurable: true,
      writable: true
    });
  } catch (e) {
    navigator.geolocation = geoShim;
  }
})();
true;
`;

function formatGeoPosition(loc) {
  return {
    coords: {
      latitude: loc.coords.latitude,
      longitude: loc.coords.longitude,
      accuracy: loc.coords.accuracy ?? 15,
      altitude: loc.coords.altitude ?? null,
      altitudeAccuracy: loc.coords.altitudeAccuracy ?? null,
      heading: loc.coords.heading ?? null,
      speed: loc.coords.speed ?? null,
    },
    timestamp: loc.timestamp ?? Date.now(),
  };
}

function TravelMapApp() {
  const webViewRef = useRef(null);
  const latestPosRef = useRef(null);
  const [url, setUrl] = useState(getDefaultAppUrl);
  const [urlInput, setUrlInput] = useState(getDefaultAppUrl);
  const [canGoBack, setCanGoBack] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const pushPositionToWebView = useCallback((pos) => {
    if (!pos || !webViewRef.current) return;
    const payload = JSON.stringify(pos);
    webViewRef.current.injectJavaScript(
      `window.__expoReceiveLocation && window.__expoReceiveLocation(${payload}); true;`
    );
  }, []);

  useEffect(() => {
    let subscription = null;
    let active = true;

    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted' || !active) {
          if (active && webViewRef.current) {
            webViewRef.current.injectJavaScript(
              `window.__expoReceiveLocationError && window.__expoReceiveLocationError({ code: 1, message: 'Location permission denied' }); true;`
            );
          }
          return;
        }

        // Instant fix from last known position if available
        const lastKnown = await Location.getLastKnownPositionAsync();
        if (lastKnown && active) {
          const pos = formatGeoPosition(lastKnown);
          latestPosRef.current = pos;
          pushPositionToWebView(pos);
        }

        // Live GPS updates
        subscription = await Location.watchPositionAsync(
          {
            accuracy: Location.Accuracy.Balanced,
            timeInterval: 3000,
            distanceInterval: 5,
          },
          (loc) => {
            if (!active) return;
            const pos = formatGeoPosition(loc);
            latestPosRef.current = pos;
            pushPositionToWebView(pos);
          }
        );
      } catch {
        // Ignore if GPS hardware/service is turned off
      }
    })();

    return () => {
      active = false;
      subscription?.remove();
    };
  }, [pushPositionToWebView]);

  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack && webViewRef.current) {
        webViewRef.current.goBack();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const handleWebViewMessage = useCallback(
    async (event) => {
      try {
        const msg = JSON.parse(event.nativeEvent.data);
        if (msg?.type === 'REQUEST_GEO') {
          if (latestPosRef.current) {
            pushPositionToWebView(latestPosRef.current);
          } else {
            const loc = await Location.getCurrentPositionAsync({
              accuracy: Location.Accuracy.Balanced,
            });
            const pos = formatGeoPosition(loc);
            latestPosRef.current = pos;
            pushPositionToWebView(pos);
          }
        }
      } catch {
        // Ignore non-JSON messages
      }
    },
    [pushPositionToWebView]
  );

  const handleRetry = () => {
    const cleaned = urlInput.trim();
    if (cleaned) {
      setLoadError(null);
      setLoading(true);
      if (cleaned !== url) {
        setUrl(cleaned);
      } else {
        webViewRef.current?.reload();
      }
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right', 'bottom']}>
      <StatusBar style="dark" />
      {loadError ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorTitle}>Cannot reach TravelMap server</Text>
          <Text style={styles.errorText}>
            Make sure your phone and PC are on the same Wi-Fi, and Vite (port 5173) + Laravel (port 8000) are running on your PC.
          </Text>
          <Text style={styles.errorDetail}>{loadError}</Text>
          <TextInput
            style={styles.input}
            value={urlInput}
            onChangeText={setUrlInput}
            autoCapitalize="none"
            autoCorrect={false}
            placeholder="http://192.168.1.7:5173"
          />
          <TouchableOpacity style={styles.button} onPress={handleRetry}>
            <Text style={styles.buttonText}>Retry Connection</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View style={styles.webWrap}>
          <WebView
            ref={webViewRef}
            source={{ uri: url }}
            style={styles.webview}
            javaScriptEnabled
            domStorageEnabled
            geolocationEnabled
            allowsBackForwardNavigationGestures
            mixedContentMode="always"
            originWhitelist={['*']}
            injectedJavaScriptBeforeContentLoaded={GEOLOCATION_BRIDGE_JS}
            onMessage={handleWebViewMessage}
            onNavigationStateChange={(nav) => setCanGoBack(nav.canGoBack)}
            onLoadStart={() => setLoading(true)}
            onLoadEnd={() => {
              setLoading(false);
              if (latestPosRef.current) {
                pushPositionToWebView(latestPosRef.current);
              }
            }}
            onError={(syntheticEvent) => {
              const { description } = syntheticEvent.nativeEvent;
              setLoading(false);
              setLoadError(`${url} — ${description}`);
            }}
          />
          {loading && (
            <View style={styles.loaderOverlay} pointerEvents="none">
              <ActivityIndicator size="large" color="#2563eb" />
              <Text style={styles.loaderText}>Loading TravelMap Sri Lanka...</Text>
            </View>
          )}
        </View>
      )}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <TravelMapApp />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8fafc',
  },
  webWrap: {
    flex: 1,
  },
  webview: {
    flex: 1,
  },
  loaderOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(248, 250, 252, 0.85)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  loaderText: {
    color: '#334155',
    fontSize: 15,
    fontWeight: '600',
  },
  errorBox: {
    flex: 1,
    padding: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#0f172a',
    marginBottom: 10,
    textAlign: 'center',
  },
  errorText: {
    fontSize: 14,
    color: '#475569',
    textAlign: 'center',
    marginBottom: 12,
    lineHeight: 20,
  },
  errorDetail: {
    fontSize: 12,
    color: '#dc2626',
    textAlign: 'center',
    marginBottom: 16,
  },
  input: {
    width: '100%',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#ffffff',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    marginBottom: 14,
  },
  button: {
    backgroundColor: '#2563eb',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 10,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '600',
  },
});
