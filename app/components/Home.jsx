"use client";
import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  Shield,
  Wifi,
  WifiOff,
  AlertTriangle,
  Activity,
  Radar,
  Zap,
  Bell,
  CheckCircle,
  XCircle,
} from "lucide-react";

// Hardcoded configuration
const BLYNK_CONFIG = {
  authToken: "dfPDkgzg9rCraR1uZbDOiDYIu4zBYqT-",
  serverUrl: "https://blynk.cloud",
};

// Arduino thresholds (from your code)
const DISTANCE_THRESHOLD = 20; // cm

export default function SmartGuardDashboard() {
  const [isConnected, setIsConnected] = useState(false);
  const [sensorData, setSensorData] = useState({
    ultrasonicDistance: 0,
    laserBeamBroken: 0,
  });
  const [lastUpdate, setLastUpdate] = useState(null);
  const [isPolling, setIsPolling] = useState(true);
  const [notificationHistory, setNotificationHistory] = useState([]);
  const [connectionError, setConnectionError] = useState(null);

  // Track previous sensor values for threshold detection
  const prevSensorRef = useRef({
    distance: 999, // Start high (safe)
    laser: 0,
    initialized: false,
  });

  const fetchSensorData = useCallback(async () => {
    try {
      // Read only V1 and V2 (drop V3)
      const pins = ["V1", "V2"];
      const promises = pins.map((pin) =>
        fetch(
          `${BLYNK_CONFIG.serverUrl}/external/api/get?token=${BLYNK_CONFIG.authToken}&${pin}`
        ).then(async (res) => {
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const data = await res.json();
          return Array.isArray(data) ? data[0] : data;
        })
      );

      const results = await Promise.all(promises);

      const newData = {
        ultrasonicDistance: Number(results[0]) || 0,
        laserBeamBroken: Number(results[1]) === 0,
      };

      console.log("📊 Sensor Data:", newData);
      console.log("📋 Previous:", prevSensorRef.current);

      setSensorData(newData);
      setLastUpdate(new Date());
      setIsConnected(true);
      setConnectionError(null);

      // THRESHOLD-BASED INTRUSION DETECTION
      if (prevSensorRef.current.initialized) {
        // Ultrasonic: Detect when distance crosses below 30cm threshold
        const wasAboveThreshold =
          prevSensorRef.current.distance >= DISTANCE_THRESHOLD ||
          prevSensorRef.current.distance === 0;
        const isNowBelowThreshold =
          newData.ultrasonicDistance > 0 &&
          newData.ultrasonicDistance < DISTANCE_THRESHOLD;

        if (wasAboveThreshold && isNowBelowThreshold) {
          console.log(
            `🚨 ULTRASONIC INTRUSION! Distance: ${newData.ultrasonicDistance}cm (threshold: ${DISTANCE_THRESHOLD}cm)`
          );
          addNotification(
            "Ultrasonic Sensor",
            `Distance: ${newData.ultrasonicDistance} cm`,
            newData.ultrasonicDistance
          );
        }

        // Laser: Detect when beam breaks (0 → 1)
        if (
          prevSensorRef.current.laser === false&&
          newData.laserBeamBroken === true
        ) {
          console.log("🚨 LASER BEAM BROKEN!");
          addNotification("Laser Beam", "Beam broken!");
        }
      } else {
        console.log("🔄 First fetch - initializing thresholds");
        prevSensorRef.current.initialized = true;
      }

      // Update previous values
      prevSensorRef.current = {
        distance: newData.ultrasonicDistance,
        laser: newData.laserBeamBroken,
        initialized: true,
      };
    } catch (error) {
      console.error("❌ Error fetching data:", error);
      setIsConnected(false);
      setConnectionError(error.message);
    }
  }, []);

  const addNotification = (sensorType, details, distance = null) => {
    const notification = {
      id: `notif-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
      sensorType,
      details,
      distance,
      timestamp: new Date(),
    };
    setNotificationHistory((prev) => [notification, ...prev].slice(0, 50));
  };

  const sendTestNotification = () => {
    addNotification("Test Sensor", "Test notification triggered", 42);
    console.log("✅ Test notification sent");
  };

  useEffect(() => {
    let isMounted = true;

    if (isPolling) {
      if (isMounted) fetchSensorData();

      const interval = setInterval(() => {
        if (isMounted) fetchSensorData();
      }, 2000);

      return () => {
        isMounted = false;
        clearInterval(interval);
      };
    }
  }, [isPolling, fetchSensorData]);

  // Determine if currently in intrusion state
  const isIntrusionActive =
    (sensorData.ultrasonicDistance > 0 &&
      sensorData.ultrasonicDistance < DISTANCE_THRESHOLD) ||
    sensorData.laserBeamBroken === 1;

  // Alarm state is purely based on intrusion
  const isBuzzerActive = isIntrusionActive;

  const toggleMonitoring = async () => {
  const newState = !isPolling;

  // 1️⃣ Update UI polling
  setIsPolling(newState);

  // 2️⃣ Send ARM / DISARM command to NodeMCU via Blynk
  try {
    await fetch(
      `${BLYNK_CONFIG.serverUrl}/external/api/update?token=${BLYNK_CONFIG.authToken}&V3=${newState ? 1 : 0}`
    );
  } catch (err) {
    console.error("Failed to update ARM state", err);
  }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900 p-6">
      <div className="max-w-7xl mx-auto">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div className="flex items-center gap-4">
            <Shield className="w-12 h-12 text-purple-400" />
            <div>
              <h1 className="text-4xl font-bold text-white">
                Smart Guard Ray System
              </h1>
              <p className="text-purple-200">Real-time Security Monitoring</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div
              className={`flex items-center gap-2 px-4 py-2 rounded-full ${
                isConnected
                  ? "bg-green-500/20 text-green-300"
                  : "bg-red-500/20 text-red-300"
              }`}
            >
              {isConnected ? (
                <Wifi className="w-5 h-5" />
              ) : (
                <WifiOff className="w-5 h-5" />
              )}
              <span className="font-medium">
                {isConnected ? "Connected" : "Disconnected"}
              </span>
            </div>

            <button
              onClick={toggleMonitoring}
              className={`px-4 py-2 rounded-lg font-medium transition-all ${
                isPolling
                  ? "bg-red-500 hover:bg-red-600"
                  : "bg-green-500 hover:bg-green-600"
              } text-white`}
            >
              {isPolling ? "Stop Monitoring" : "Start Monitoring"}
            </button>
          </div>
        </div>

        {/* Connection Error */}
        {connectionError && (
          <div className="mb-6 bg-red-500/20 border border-red-500/50 rounded-lg p-4 flex items-start gap-3">
            <AlertTriangle className="w-6 h-6 text-red-400 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-red-300 font-semibold">Connection Error</p>
              <p className="text-red-200 text-sm mt-1">{connectionError}</p>
            </div>
          </div>
        )}

        {/* Sensor Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          {/* Intrusion Status */}
          <div
            className={`bg-white/10 backdrop-blur-lg rounded-xl p-6 border ${
              isIntrusionActive
                ? "border-red-500 shadow-lg shadow-red-500/20"
                : "border-white/20"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <AlertTriangle
                className={`w-8 h-8 ${
                  isIntrusionActive ? "text-red-400" : "text-blue-400"
                }`}
              />
              {isIntrusionActive ? (
                <XCircle className="w-6 h-6 text-red-400" />
              ) : (
                <CheckCircle className="w-6 h-6 text-green-400" />
              )}
            </div>
            <h3 className="text-white font-semibold mb-1">Intrusion Status</h3>
            <p
              className={`text-2xl font-bold ${
                isIntrusionActive ? "text-red-400" : "text-green-400"
              }`}
            >
              {isIntrusionActive ? "ALERT!" : "CLEAR"}
            </p>
          </div>

          {/* Distance */}
          <div className="bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-white/20">
            <div className="flex items-center justify-between mb-4">
              <Radar className="w-8 h-8 text-green-400" />
              <Activity className="w-6 h-6 text-green-400" />
            </div>
            <h3 className="text-white font-semibold mb-1">Distance</h3>
            <p className="text-2xl font-bold text-green-400">
              {sensorData.ultrasonicDistance} cm
            </p>
            <p className="text-xs text-white/50 mt-1">
              Threshold: &lt; {DISTANCE_THRESHOLD}cm
            </p>
          </div>

          {/* Laser Beam */}
          <div
            className={`bg-white/10 backdrop-blur-lg rounded-xl p-6 border ${
              sensorData.laserBeamBroken
                ? "border-orange-500 shadow-lg shadow-orange-500/20"
                : "border-white/20"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <Zap
                className={`w-8 h-8 ${
                  sensorData.laserBeamBroken
                    ? "text-orange-400"
                    : "text-orange-300"
                }`}
              />
              {sensorData.laserBeamBroken ? (
                <XCircle className="w-6 h-6 text-orange-400" />
              ) : (
                <CheckCircle className="w-6 h-6 text-green-400" />
              )}
            </div>
            <h3 className="text-white font-semibold mb-1">Laser Beam</h3>
            <p
              className={`text-2xl font-bold ${
                sensorData.laserBeamBroken
                  ? "text-orange-400"
                  : "text-green-400"
              }`}
            >
              {sensorData.laserBeamBroken ? "BROKEN" : "INTACT"}
            </p>
          </div>

          {/* Alarm - uses inferred intrusion state only */}
          <div
            className={`bg-white/10 backdrop-blur-lg rounded-xl p-6 border ${
              isBuzzerActive
                ? "border-red-500 shadow-lg shadow-red-500/20"
                : "border-white/20"
            }`}
          >
            <div className="flex items-center justify-between mb-4">
              <Bell
                className={`w-8 h-8 ${
                  isBuzzerActive
                    ? "text-red-400 animate-pulse"
                    : "text-gray-400"
                }`}
              />
            </div>
            <h3 className="text-white font-semibold mb-1">Alarm</h3>
            <p
              className={`text-2xl font-bold ${
                isBuzzerActive ? "text-red-400" : "text-gray-400"
              }`}
            >
              {isBuzzerActive ? "BUZZING" : "OFF"}
            </p>
            {isBuzzerActive && (
              <p className="text-xs text-red-300 mt-1 animate-pulse">
                🔊 Active
              </p>
            )}
          </div>
        </div>

        {/* Notification History & Controls */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Notification History */}
          <div className="lg:col-span-2 bg-white/10 backdrop-blur-lg rounded-xl p-6 border border-white/20">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-2xl font-bold text-white flex items-center gap-2">
                <Bell className="w-6 h-6" />
                Notification History
              </h2>
              <button
                onClick={sendTestNotification}
                className="px-3 py-1.5 bg-blue-500/20 hover:bg-blue-500/30 border border-blue-500/50 rounded-lg text-blue-300 text-sm font-medium transition-all"
              >
                🧪 Test
              </button>
            </div>

            <div className="space-y-3 max-h-96 overflow-y-auto">
              {notificationHistory.length === 0 ? (
                <div className="text-center py-8 text-purple-200">
                  <CheckCircle className="w-12 h-12 mx-auto mb-3 text-green-400" />
                  <p>No intrusion events detected yet.</p>
                  <p className="text-sm text-purple-300 mt-2">
                    Threshold: Distance &lt; {DISTANCE_THRESHOLD}cm or Laser
                    broken
                  </p>
                </div>
              ) : (
                notificationHistory.map((notification) => (
                  <div
                    key={notification.id}
                    className="p-4 rounded-lg border bg-red-500/20 border-red-500/30 hover:bg-red-500/30 transition-colors"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <div className="flex items-center gap-2 mb-1">
                          <AlertTriangle className="w-5 h-5 text-red-400" />
                          <p className="font-semibold text-red-300">
                            {notification.sensorType}
                          </p>
                        </div>
                        <p className="text-sm text-red-200">
                          {notification.details}
                        </p>
                        <div className="flex items-center gap-4 text-sm text-white/60 mt-2">
                          <span>
                            📅 {notification.timestamp.toLocaleDateString()}
                          </span>
                          <span>
                            🕒 {notification.timestamp.toLocaleTimeString()}
                          </span>
                        </div>
                      </div>
                      <Bell className="w-5 h-5 text-red-400 flex-shrink-0 ml-2" />
                    </div>
                  </div>
                ))
              )}
            </div>

            {notificationHistory.length > 0 && (
              <div className="mt-4 pt-4 border-t border-white/10 flex justify-between items-center">
                <p className="text-xs text-purple-300">
                  Total Events: {notificationHistory.length}
                </p>
                <button
                  onClick={() => setNotificationHistory([])}
                  className="text-xs text-red-300 hover:text-red-200 underline"
                >
                  Clear History
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
