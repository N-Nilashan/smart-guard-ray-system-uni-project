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
  TrendingUp,
  Clock,
  Zap as AlertIcon,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

// Hardcoded configuration
const BLYNK_CONFIG = {
  authToken: "dfPDkgzg9rCraR1uZbDOiDYIu4zBYqT-",
  serverUrl: "https://blynk.cloud",
};

// Arduino thresholds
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

        if (
          prevSensorRef.current.laser === false &&
          newData.laserBeamBroken === true
        ) {
          console.log("🚨 LASER BEAM BROKEN!");
          addNotification("Laser Beam", "Beam broken!");
        }
      } else {
        console.log("🔄 First fetch - initializing thresholds");
        prevSensorRef.current.initialized = true;
      }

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

  const isIntrusionActive =
    (sensorData.ultrasonicDistance > 0 &&
      sensorData.ultrasonicDistance < DISTANCE_THRESHOLD) ||
    sensorData.laserBeamBroken === 1;

  const isBuzzerActive = isIntrusionActive;

  const toggleMonitoring = async () => {
    const newState = !isPolling;

    // 1️⃣ Update UI polling
    setIsPolling(newState);

    // 2️⃣ Send ARM / DISARM command to NodeMCU via Blynk
    try {
      await fetch(
        `${BLYNK_CONFIG.serverUrl}/external/api/update?token=${
          BLYNK_CONFIG.authToken
        }&V3=${newState ? 1 : 0}`
      );
    } catch (err) {
      console.error("Failed to update ARM state", err);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900">
      {/* Animated background gradient */}
      <div className="fixed inset-0 opacity-30 pointer-events-none">
        <div className="absolute inset-0 bg-gradient-to-r from-blue-600/20 via-transparent to-purple-600/20" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto px-4 py-8 sm:px-6 lg:px-8">
        {/* Premium Header */}
        <motion.div
          className="mb-12"
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-6">
              <motion.div
                className="p-4 rounded-2xl bg-gradient-to-br from-blue-500 to-cyan-500 shadow-2xl shadow-blue-500/50"
                whileHover={{ scale: 1.05 }}
              >
                <Shield className="w-10 h-10 text-white" />
              </motion.div>
              <div>
                <h1 className="text-5xl font-black bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent" style={{ fontFamily: 'var(--font-inter)' }}>
                  Smart Guard Ray
                </h1>
                <p className="text-lg text-slate-300 mt-2 font-medium" style={{ fontFamily: 'var(--font-inter)' }}>
                  Advanced Security Monitoring System
                </p>
              </div>
            </div>

            {/* Top Right Controls */}
            <div className="flex items-center gap-4">
              {/* Connection Status */}
              <motion.div
                className={`px-6 py-3 rounded-xl backdrop-blur-md border transition-all ${
                  isConnected
                    ? "bg-emerald-500/10 border-emerald-500/50 shadow-lg shadow-emerald-500/20"
                    : "bg-red-500/10 border-red-500/50 shadow-lg shadow-red-500/20"
                }`}
                whileHover={{ scale: 1.02 }}
              >
                <div className="flex items-center gap-3">
                  {isConnected ? (
                    <>
                      <motion.div
                        className="w-3 h-3 rounded-full bg-emerald-500"
                        animate={{ scale: [1, 1.2, 1] }}
                        transition={{ duration: 2, repeat: Infinity }}
                      />
                      <span className="text-emerald-300 font-semibold">
                        Connected
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="w-5 h-5 text-red-400" />
                      <span className="text-red-300 font-semibold">
                        Disconnected
                      </span>
                    </>
                  )}
                </div>
              </motion.div>

              {/* Control Button */}
              <motion.button
                onClick={toggleMonitoring}
                className={`px-8 py-3 rounded-xl hover:cursor-pointer font-bold text-white transition-all backdrop-blur-md border ${
                  isPolling
                    ? "bg-gradient-to-r from-red-600 to-red-500 border-red-400/50 shadow-lg shadow-red-500/30 hover:shadow-xl hover:shadow-red-500/40"
                    : "bg-gradient-to-r from-emerald-600 to-emerald-500 border-emerald-400/50 shadow-lg shadow-emerald-500/30 hover:shadow-xl hover:shadow-emerald-500/40"
                }`}
                whileHover={{ scale: 1.05 }}
                whileTap={{ scale: 0.95 }}
              >
                {isPolling ? "🔴 Stop Monitoring" : "🟢 Start Monitoring"}
              </motion.button>
            </div>
          </div>
        </motion.div>

        {/* Connection Error Alert */}
        <AnimatePresence>
          {connectionError && (
            <motion.div
              className="mb-8 bg-gradient-to-r from-red-600/20 to-red-500/10 backdrop-blur-lg rounded-2xl p-6 border border-red-500/50 flex items-start gap-4 shadow-lg shadow-red-500/20"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 20 }}
            >
              <AlertTriangle className="w-7 h-7 text-red-400 flex-shrink-0 mt-1" />
              <div className="flex-1">
                <p className="text-red-300 font-bold text-lg">
                  Connection Error
                </p>
                <p className="text-red-200 text-sm mt-2">{connectionError}</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Main Status Panels */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 mb-10">
          {/* Intrusion Status - Premium Card */}
          <motion.div
            className={`group relative rounded-2xl backdrop-blur-xl border overflow-hidden transition-all ${
              isIntrusionActive
                ? "bg-gradient-to-br from-red-600/20 to-red-500/10 border-red-500/50 shadow-2xl shadow-red-500/30"
                : "bg-gradient-to-br from-emerald-600/20 to-emerald-500/10 border-emerald-500/50 shadow-lg shadow-emerald-500/20"
            }`}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.1 }}
            whileHover={{ scale: 1.02, y: -5 }}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div
                  className={`p-3 rounded-xl ${
                    isIntrusionActive ? "bg-red-500/20" : "bg-emerald-500/20"
                  }`}
                >
                  <AlertTriangle
                    className={`w-6 h-6 ${
                      isIntrusionActive ? "text-red-400" : "text-emerald-400"
                    }`}
                  />
                </div>
                {isIntrusionActive && (
                  <motion.div
                    animate={{ scale: [1, 1.1, 1] }}
                    transition={{ duration: 0.8, repeat: Infinity }}
                  >
                    <AlertIcon className="w-6 h-6 text-red-500" />
                  </motion.div>
                )}
              </div>
              <h3 className="text-slate-200 font-bold text-sm uppercase tracking-wider mb-2">
                Intrusion Status
              </h3>
              <div className="flex items-baseline gap-2">
                <p
                  className={`text-4xl font-black ${
                    isIntrusionActive ? "text-red-400" : "text-emerald-400"
                  }`}
                >
                  {isIntrusionActive ? "⚠" : "✓"}
                </p>
                <p className="text-slate-300 font-semibold">
                  {isIntrusionActive ? "ALERT!" : "SECURE"}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Distance Card */}
          <motion.div
            className="group relative rounded-2xl backdrop-blur-xl bg-gradient-to-br from-cyan-600/20 to-blue-500/10 border border-cyan-500/50 shadow-lg shadow-cyan-500/20 overflow-hidden"
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.15 }}
            whileHover={{ scale: 1.02, y: -5 }}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div className="p-3 rounded-xl bg-cyan-500/20">
                  <Radar className="w-6 h-6 text-cyan-400" />
                </div>
                <TrendingUp className="w-5 h-5 text-cyan-300/50" />
              </div>
              <h3 className="text-slate-200 font-bold text-sm uppercase tracking-wider mb-3">
                Distance Sensor
              </h3>
                <p className="text-4xl font-black text-cyan-300" style={{ fontFamily: 'var(--font-space-mono)' }}>
                {sensorData.ultrasonicDistance}
                <span className="text-lg text-cyan-400/70 ml-2" style={{ fontFamily: 'var(--font-space-mono)' }}>cm</span>
              </p>
              <div className="mt-4 pt-4 border-t border-cyan-500/20">
                <p className="text-xs text-cyan-300/60 font-medium" style={{ fontFamily: 'var(--font-space-mono)' }}>
                  Safe Threshold: &lt; {DISTANCE_THRESHOLD}cm
                </p>
              </div>
            </div>
          </motion.div>

          {/* Laser Beam Card */}
          <motion.div
            className={`group relative rounded-2xl backdrop-blur-xl border overflow-hidden transition-all ${
              sensorData.laserBeamBroken
                ? "bg-gradient-to-br from-amber-600/20 to-orange-500/10 border-amber-500/50 shadow-2xl shadow-amber-500/30"
                : "bg-gradient-to-br from-purple-600/20 to-purple-500/10 border-purple-500/50 shadow-lg shadow-purple-500/20"
            }`}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.2 }}
            whileHover={{ scale: 1.02, y: -5 }}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div
                  className={`p-3 rounded-xl ${
                    sensorData.laserBeamBroken
                      ? "bg-amber-500/20"
                      : "bg-purple-500/20"
                  }`}
                >
                  <Zap
                    className={`w-6 h-6 ${
                      sensorData.laserBeamBroken
                        ? "text-amber-400"
                        : "text-purple-400"
                    }`}
                  />
                </div>
                {sensorData.laserBeamBroken && (
                  <motion.div
                    animate={{ rotate: [0, 10, -10, 0] }}
                    transition={{ duration: 0.6, repeat: Infinity }}
                  >
                    <AlertIcon className="w-6 h-6 text-amber-500" />
                  </motion.div>
                )}
              </div>
              <h3 className="text-slate-200 font-bold text-sm uppercase tracking-wider mb-2">
                Laser Beam
              </h3>
              <p
                className={`text-3xl font-black ${
                  sensorData.laserBeamBroken
                    ? "text-amber-400"
                    : "text-purple-400"
                }`}
              >
                {sensorData.laserBeamBroken ? "BROKEN" : "INTACT"}
              </p>
            </div>
          </motion.div>

          {/* Alarm Status Card */}
          <motion.div
            className={`group relative rounded-2xl backdrop-blur-xl border overflow-hidden transition-all ${
              isBuzzerActive
                ? "bg-gradient-to-br from-red-600/20 to-pink-500/10 border-red-500/50 shadow-2xl shadow-red-500/30"
                : "bg-gradient-to-br from-slate-600/20 to-slate-500/10 border-slate-500/50 shadow-lg shadow-slate-500/20"
            }`}
            initial={{ scale: 0.9, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ duration: 0.5, delay: 0.25 }}
            whileHover={{ scale: 1.02, y: -5 }}
          >
            <div className="p-6">
              <div className="flex items-center justify-between mb-4">
                <div
                  className={`p-3 rounded-xl ${
                    isBuzzerActive ? "bg-red-500/20" : "bg-slate-500/20"
                  }`}
                >
                  <Bell
                    className={`w-6 h-6 ${
                      isBuzzerActive ? "text-red-400" : "text-slate-400"
                    }`}
                  />
                </div>
                {isBuzzerActive && (
                  <motion.div
                    animate={{ scale: [1, 1.2, 1] }}
                    transition={{ duration: 0.5, repeat: Infinity }}
                  >
                    <Bell className="w-6 h-6 text-red-500" />
                  </motion.div>
                )}
              </div>
              <h3 className="text-slate-200 font-bold text-sm uppercase tracking-wider mb-2">
                Alarm Status
              </h3>
              <p
                className={`text-3xl font-black ${
                  isBuzzerActive ? "text-red-400" : "text-slate-400"
                }`}
              >
                {isBuzzerActive ? "🔊" : "🔇"}
              </p>
              {isBuzzerActive && (
                <p className="text-xs text-red-300 mt-3 font-bold animate-pulse">
                  ACTIVELY BUZZING
                </p>
              )}
            </div>
          </motion.div>
        </div>

        {/* Event History Section */}
        <motion.div
          className="rounded-2xl backdrop-blur-xl bg-gradient-to-br from-slate-800/40 to-slate-900/40 border border-slate-700/50 shadow-2xl overflow-hidden"
          initial={{ scale: 0.95, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.6, delay: 0.3 }}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-slate-800/80 to-slate-900/60 border-b border-slate-700/50 px-8 py-6 flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 rounded-xl bg-blue-500/20">
                <Bell className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <h2 className="text-2xl font-black text-white">Event Log</h2>
                <p className="text-sm text-slate-400 mt-1">
                  {notificationHistory.length} event
                  {notificationHistory.length !== 1 ? "s" : ""} detected
                </p>
              </div>
            </div>
            <button
              onClick={sendTestNotification}
              className="px-6 hover:cursor-pointer py-2.5 bg-gradient-to-r from-blue-600 to-blue-500 text-white font-bold rounded-xl hover:shadow-lg hover:shadow-blue-500/50 transition-all border border-blue-400/50"              style={{ fontFamily: 'var(--font-inter)' }}              whileHover={{ scale: 1.05 }}
            >
              🧪 Test Alert
            </button>
          </div>

          {/* Event List */}
          <div className="p-8">
            {notificationHistory.length === 0 ? (
              <motion.div
                className="text-center py-16"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
              >
                <motion.div
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{ duration: 3, repeat: Infinity }}
                  className="mb-4"
                >
                  <CheckCircle className="w-20 h-20 mx-auto text-emerald-400" />
                </motion.div>
                <p className="text-xl font-bold text-slate-300 mb-2">
                  All Clear
                </p>
                <p className="text-slate-400 text-sm">
                  No intrusion events detected. System is secure.
                </p>
              </motion.div>
            ) : (
              <div className="space-y-4 max-h-96 overflow-y-auto">
                <AnimatePresence mode="popLayout">
                  {notificationHistory.map((notification, index) => (
                    <motion.div
                      key={notification.id}
                      className="p-5 rounded-xl bg-gradient-to-r from-red-600/20 to-orange-500/20 border border-red-500/40 hover:border-red-500/70 transition-all group"
                      initial={{ opacity: 0, x: -20 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: 20 }}
                      transition={{ duration: 0.3 }}
                    >
                      <div className="flex items-start gap-4">
                        <div className="mt-1 p-2 rounded-lg bg-red-500/20">
                          <AlertTriangle className="w-5 h-5 text-red-400" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <p className="font-bold text-red-300 truncate">
                              {notification.sensorType}
                            </p>
                            {index === 0 && (
                              <span className="text-xs px-2 py-1 rounded-full bg-red-500/50 text-red-200 font-semibold">
                                Latest
                              </span>
                            )}
                          </div>
                          <p className="text-sm text-red-200/80 mb-2">
                            {notification.details}
                          </p>
                          <div className="flex items-center gap-4 text-xs text-slate-400" style={{ fontFamily: 'var(--font-space-mono)' }}>
                            <div className="flex items-center gap-1">
                              <Clock className="w-4 h-4" />
                              <span>
                                {notification.timestamp.toLocaleTimeString()}
                              </span>
                            </div>
                            <div>
                              {notification.timestamp.toLocaleDateString()}
                            </div>
                          </div>
                        </div>
                        <AlertIcon className="w-5 h-5 text-red-500/50 flex-shrink-0" />
                      </div>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>
            )}

            {/* Clear Button */}
            {notificationHistory.length > 0 && (
              <div className="mt-6 pt-6 border-t border-slate-700/50 flex justify-end">
                <button
                  onClick={() => setNotificationHistory([])}
                  className="text-sm font-bold hover:cursor-pointer  text-slate-400 hover:text-red-400 transition-colors"
                >
                  Clear Event Log
                </button>
              </div>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  );
}
