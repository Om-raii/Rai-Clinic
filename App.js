import React, { useState, useRef, useEffect } from 'react';
import {
  StyleSheet,
  Text,
  View,
  TextInput,
  TouchableOpacity,
  FlatList,
  Platform,
  KeyboardAvoidingView,
  SafeAreaView,
  Animated,
  ScrollView,
  Modal,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

// ─── Platform-safe AsyncStorage shim ─────────────────────────────────────────
const AsyncStorage =
  Platform.OS === 'web'
    ? {
        getItem:    async (k)    => { try { return Promise.resolve(window.localStorage.getItem(k));      } catch { return null; } },
        setItem:    async (k, v) => { try { window.localStorage.setItem(k, v);  return Promise.resolve(); } catch {} },
        removeItem: async (k)    => { try { window.localStorage.removeItem(k); return Promise.resolve(); } catch {} },
      }
    : require('@react-native-async-storage/async-storage').default;

// ═══════════════════════════════════════════════════════════════════════════════
// MOCK PATIENT REGISTRY — local data matrix
// ═══════════════════════════════════════════════════════════════════════════════
const PATIENT_REGISTRY = [
  {
    patientId: 'RC-001',
    patientName: 'Amitab Bachpan',
    assignedDoctor: 'Dr. Shayan Khan',
    diagnosedCondition: 'Acute Viral Upper Respiratory Tract Infection',
    nextAppointment: { date: 'Next Monday', time: '07:00 PM', fee: 'Rs 0 (Free Follow-up)' },
    activePrescription: [
      {
        medicationName: 'Panadol Tablet (500mg)',
        dosageInstructions: 'Take 1 tablet after breakfast and 1 tablet after dinner.',
        intakeTimings: 'Morning & Evening — strictly after meals',
        purpose: 'Fever reduction and analgesic pain relief',
      },
      {
        medicationName: 'Cofcol Syrup',
        dosageInstructions: 'Take 2 teaspoons (10 ml) at midday with a full glass of water.',
        intakeTimings: 'Afternoon — once daily at 1:00 PM',
        purpose: 'Cough suppression and nasal congestion relief',
      },
    ],
  },
  {
    patientId: 'RC-002',
    patientName: 'Sara Khalid',
    assignedDoctor: 'Dr. Shayan Khan',
    diagnosedCondition: 'Hypertension & Mild Gastritis',
    nextAppointment: { date: 'This Thursday', time: '05:30 PM', fee: 'Rs 0 (Free Follow-up)' },
    activePrescription: [
      {
        medicationName: 'Amlodipine Tablet (5mg)',
        dosageInstructions: 'Take 1 tablet in the morning before breakfast.',
        intakeTimings: 'Morning — once daily on empty stomach',
        purpose: 'Blood pressure regulation and cardiovascular support',
      },
      {
        medicationName: 'Omeprazole Capsule (20mg)',
        dosageInstructions: 'Take 1 capsule 30 minutes before lunch.',
        intakeTimings: 'Pre-lunch — 30 minutes before eating',
        purpose: 'Gastric acid control and ulcer prevention',
      },
    ],
  },
  {
    patientId: 'RC-003',
    patientName: 'Vineeta Kumari Skeleton',
    assignedDoctor: 'Dr. Shayan Khan',
    diagnosedCondition: 'Type 2 Diabetes — Early Stage Management',
    nextAppointment: { date: 'Next Wednesday', time: '06:00 PM', fee: 'Rs 0 (Free Follow-up)' },
    activePrescription: [
      {
        medicationName: 'Metformin Tablet (500mg)',
        dosageInstructions: 'Take 1 tablet with breakfast and 1 tablet with dinner.',
        intakeTimings: 'Twice daily — always with meals to minimise GI effects',
        purpose: 'Blood glucose regulation and insulin sensitivity improvement',
      },
    ],
  },
];

// ─── Default active patient (index 0; can be driven from login later) ─────────
const DEFAULT_PATIENT = PATIENT_REGISTRY[0];

// ─── Quick action chips ───────────────────────────────────────────────────────
const QUICK_ACTIONS = [
  '📅 Next Appointment',
  '💊 Prescription Intake',
  '💬 Message Dr. Shayan',
];

// ─── Voice variant queries (generic; intent parser determines the response) ───
const VOICE_VARIANTS = [
  'When is my next follow-up checkup with the doctor?',
  'Can I take the syrup before dinner?',
  'Please confirm my appointment update.',
  'What are my current medicine timings and dosage schedule?',
  'I need to message the doctor about my symptoms.',
];

// ═══════════════════════════════════════════════════════════════════════════════
// INTENT PARSER
// Returns one of: 'appointment' | 'prescription' | 'outbox' | 'text'
// ═══════════════════════════════════════════════════════════════════════════════
const parseIntent = (text) => {
  const q = text.toLowerCase();

  const appointmentKw = ['appointment', 'next', 'monday', 'thursday', 'wednesday', 'visit', 'checkup', 'schedule', 'confirm', 'book', 'slot'];
  const prescriptionKw = ['tablet', 'medicine', 'medication', 'dose', 'dosage', 'timing', 'syrup', 'capsule', 'intake', 'eat', 'take', 'before', 'after', 'breakfast', 'dinner', 'lunch', 'panadol', 'cofcol', 'amlodipine', 'omeprazole', 'metformin'];
  const outboxKw       = ['message', 'send', 'contact', 'call', 'tell', 'inform', 'speak', 'write', 'doctor', 'dr.', 'shayan'];

  const score = (keywords) => keywords.reduce((acc, kw) => acc + (q.includes(kw) ? 1 : 0), 0);

  const apptScore   = score(appointmentKw);
  const rxScore     = score(prescriptionKw);
  const outboxScore = score(outboxKw);

  const max = Math.max(apptScore, rxScore, outboxScore);
  if (max === 0) return 'text';
  if (max === apptScore)   return 'appointment';
  if (max === rxScore)     return 'prescription';
  return 'outbox';
};

// ═══════════════════════════════════════════════════════════════════════════════
// AppContent
// ═══════════════════════════════════════════════════════════════════════════════
const AppContent = () => {
  const [activePatient, setActivePatient] = useState(DEFAULT_PATIENT);
  const [messages, setMessages]           = useState([]);
  const [inputText, setInputText]         = useState('');
  const [isTyping, setIsTyping]           = useState(false);
  const [isRecording, setIsRecording]     = useState(false);
  const [toastMessage, setToastMessage]   = useState(null);
  const [showSettings, setShowSettings]   = useState(false);
  const [showPatientSwitch, setShowPatientSwitch] = useState(false);

  // Persisted UI flags (per-patient keys)
  const [isAlarmSet,      setIsAlarmSet]      = useState(false);
  const [isApptConfirmed, setIsApptConfirmed] = useState(false);
  const [apiKey,    setApiKey]    = useState('');
  const [tempApiKey,setTempApiKey]= useState('');

  // Voice variant cursor — cycles sequentially
  const voiceCursor = useRef(0);

  const flatListRef  = useRef(null);
  const glowAnim     = useRef(new Animated.Value(1)).current;
  const toastOpacity = useRef(new Animated.Value(0)).current;
  const barAnims     = useRef([10, 20, 15, 25, 10].map(v => new Animated.Value(v))).current;

  // Build welcome message for active patient
  const buildWelcome = (patient) => ({
    id: `welcome-${patient.patientId}`,
    sender: 'bot',
    type: 'text',
    text: `Welcome back, ${patient.patientName}! 👋 I am ${patient.assignedDoctor}'s AI Care Companion. Your initial checkup for "${patient.diagnosedCondition}" is complete. Would you like to review your active prescription, confirm your next follow-up appointment, or send a message to your doctor?`,
  });

  // Init messages and load persisted state whenever active patient changes
  useEffect(() => {
    setMessages([buildWelcome(activePatient)]);
    setIsAlarmSet(false);
    setIsApptConfirmed(false);

    (async () => {
      try {
        const alarm = await AsyncStorage.getItem(`alarmSet_${activePatient.patientId}`);
        const appt  = await AsyncStorage.getItem(`apptConfirmed_${activePatient.patientId}`);
        const key   = await AsyncStorage.getItem('geminiApiKey');
        if (alarm === 'true') setIsAlarmSet(true);
        if (appt  === 'true') setIsApptConfirmed(true);
        if (key)              setApiKey(key);
      } catch (e) { console.error(e); }
    })();
  }, [activePatient]);

  // ── Glow ring while AI is processing ─────────────────────────────────────
  useEffect(() => {
    if (isTyping) {
      Animated.loop(
        Animated.sequence([
          Animated.timing(glowAnim, { toValue: 1.35, duration: 600, useNativeDriver: true }),
          Animated.timing(glowAnim, { toValue: 1,    duration: 600, useNativeDriver: true }),
        ])
      ).start();
    } else {
      glowAnim.stopAnimation();
      glowAnim.setValue(1);
    }
  }, [isTyping]);

  // ── Audio spectrum bars ───────────────────────────────────────────────────
  useEffect(() => {
    if (!isRecording) return;
    const anims = barAnims.map((anim, i) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(anim, { toValue: Math.random() * 40 + 10, duration: 280 + i * 80, useNativeDriver: false }),
          Animated.timing(anim, { toValue: 10,                      duration: 280 + i * 80, useNativeDriver: false }),
        ])
      )
    );
    anims.forEach(a => a.start());
    return () => anims.forEach(a => a.stop());
  }, [isRecording]);

  // ── Toast ─────────────────────────────────────────────────────────────────
  const showToast = (msg) => {
    setToastMessage(msg);
    toastOpacity.setValue(0);
    Animated.timing(toastOpacity, { toValue: 1, duration: 300, useNativeDriver: true }).start(() => {
      setTimeout(() => {
        Animated.timing(toastOpacity, { toValue: 0, duration: 400, useNativeDriver: true })
          .start(() => setToastMessage(null));
      }, 4200);
    });
  };

  // ── Auto-scroll ───────────────────────────────────────────────────────────
  const scrollToBottom = () =>
    setTimeout(() => flatListRef.current?.scrollToEnd({ animated: true }), 100);

  // ── Core message dispatcher ───────────────────────────────────────────────
  const handleSend = (text) => {
    if (!text.trim()) return;

    const userMsg = { id: `${Date.now()}`, text, sender: 'user', type: 'text' };
    setMessages(prev => [...prev, userMsg]);
    setInputText('');
    scrollToBottom();
    setIsTyping(true);

    setTimeout(() => {
      setIsTyping(false);

      const intent = parseIntent(text);
      let botMsg;

      if (intent === 'text') {
        botMsg = {
          id: `${Date.now() + 1}`,
          sender: 'bot',
          type: 'text',
          text: `Understood, ${activePatient.patientName}. Could you provide a bit more detail so I can assist you accurately?`,
        };
      } else {
        // Pass the active patient record into the card payload
        botMsg = {
          id: `${Date.now() + 1}`,
          sender: 'bot',
          type: intent,
          patient: activePatient, // dynamic patient snapshot
        };
      }

      setMessages(prev => [...prev, botMsg]);
      scrollToBottom();
    }, 1400);
  };

  // ── Voice recording: sequential variant cycling ───────────────────────────
  const toggleRecording = () => {
    if (isRecording) {
      setIsRecording(false);
      const variant = VOICE_VARIANTS[voiceCursor.current % VOICE_VARIANTS.length];
      voiceCursor.current += 1;
      handleSend(`🎙️ ${variant}`);
    } else {
      setIsRecording(true);
    }
  };

  // ── Persisted action handlers (keyed per patient) ─────────────────────────
  const handleConfirmAppointment = async () => {
    try {
      await AsyncStorage.setItem(`apptConfirmed_${activePatient.patientId}`, 'true');
      setIsApptConfirmed(true);
      showToast(`Confirmed! ${activePatient.patientName}'s follow-up with ${activePatient.assignedDoctor} is now scheduled for ${activePatient.nextAppointment.date} at ${activePatient.nextAppointment.time}.`);
    } catch (e) { console.error(e); }
  };

  const handleSetAlarm = async () => {
    try {
      await AsyncStorage.setItem(`alarmSet_${activePatient.patientId}`, 'true');
      setIsAlarmSet(true);
      showToast(`Daily medication reminders activated for ${activePatient.patientName}! You will be notified at each scheduled dose time.`);
    } catch (e) { console.error(e); }
  };

  const handleSaveApiKey = async () => {
    try {
      await AsyncStorage.setItem('geminiApiKey', tempApiKey);
      setApiKey(tempApiKey);
      setShowSettings(false);
      showToast('Gemini API Key saved securely to your device.');
    } catch (e) { console.error(e); }
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // RENDERERS
  // ═══════════════════════════════════════════════════════════════════════════
  const renderMessage = ({ item }) => {
    const isUser = item.sender === 'user';
    // Use the patient snapshot embedded in the card message (data isolation)
    const patient = item.patient || activePatient;

    // ── Appointment Card ────────────────────────────────────────────────────
    if (item.type === 'appointment') {
      const appt = patient.nextAppointment;
      return (
        <View style={styles.botRow}>
          <View style={styles.botAvatar}><Ionicons name="medkit" size={16} color="#fff" /></View>
          <View style={styles.card}>
            <View style={styles.badgeRow}>
              <View style={styles.badge}><Text style={styles.badgeText}>FREE FOLLOW-UP</Text></View>
            </View>
            <Text style={styles.cardPatientId}>Patient ID: {patient.patientId}</Text>
            <Text style={styles.cardTitle}>{patient.assignedDoctor}</Text>
            <Text style={styles.cardSub}>{patient.diagnosedCondition}</Text>
            <View style={styles.tagsRow}>
              <View style={styles.tag}>
                <Ionicons name="calendar-outline" size={13} color="#0d9488" />
                <Text style={styles.tagText}>{appt.date}</Text>
              </View>
              <View style={styles.tag}>
                <Ionicons name="time-outline" size={13} color="#0d9488" />
                <Text style={styles.tagText}>{appt.time}</Text>
              </View>
            </View>
            <View style={styles.feeRow}>
              <Ionicons name="wallet-outline" size={13} color="#64748b" />
              <Text style={styles.feeText}> {appt.fee}</Text>
            </View>
            <TouchableOpacity
              style={[styles.actionBtn, isApptConfirmed && styles.actionBtnDone]}
              onPress={handleConfirmAppointment}
              disabled={isApptConfirmed}
            >
              <Ionicons name={isApptConfirmed ? 'checkmark-circle' : 'calendar'} size={17} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.actionBtnText}>
                {isApptConfirmed ? 'Appointment Confirmed ✓' : 'Confirm Follow-up Visit'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    // ── Prescription Card ───────────────────────────────────────────────────
    if (item.type === 'prescription') {
      const meds = patient.activePrescription;
      return (
        <View style={styles.botRow}>
          <View style={styles.botAvatar}><Ionicons name="medkit" size={16} color="#fff" /></View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Active Prescription — {patient.patientName}</Text>
            <Text style={styles.conditionTag}>{patient.diagnosedCondition}</Text>

            {meds.map((med, idx) => (
              <View
                key={idx}
                style={[
                  styles.medItem,
                  idx === meds.length - 1 && { borderBottomWidth: 0, marginBottom: 0, paddingBottom: 0 },
                ]}
              >
                <View style={styles.medHeader}>
                  <View style={styles.medDot} />
                  <Text style={styles.medName}>{med.medicationName}</Text>
                </View>
                <View style={styles.medDetail}>
                  <Ionicons name="clipboard-outline" size={12} color="#0d9488" />
                  <Text style={styles.medDose}> {med.dosageInstructions}</Text>
                </View>
                <View style={styles.medDetail}>
                  <Ionicons name="time-outline" size={12} color="#64748b" />
                  <Text style={styles.medTiming}> {med.intakeTimings}</Text>
                </View>
                <Text style={styles.medPurpose}>↳ {med.purpose}</Text>
              </View>
            ))}

            <TouchableOpacity
              style={[styles.actionBtn, { marginTop: 15 }, isAlarmSet && styles.actionBtnDone]}
              onPress={handleSetAlarm}
              disabled={isAlarmSet}
            >
              <Ionicons name={isAlarmSet ? 'checkmark-circle' : 'alarm-outline'} size={17} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.actionBtnText}>
                {isAlarmSet ? 'Dose Reminders Active ✓' : 'Set Daily Dose Reminders'}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    // ── Outbox Card ─────────────────────────────────────────────────────────
    if (item.type === 'outbox') {
      return (
        <View style={styles.botRow}>
          <View style={styles.botAvatar}><Ionicons name="medkit" size={16} color="#fff" /></View>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>Message to {patient.assignedDoctor}</Text>
            <Text style={styles.cardPatientId}>From: {patient.patientName}  ·  ID: {patient.patientId}</Text>
            <View style={styles.draftBox}>
              <Text style={styles.draftText}>
                "{patient.assignedDoctor}, I have a follow-up query regarding my {patient.activePrescription[0]?.medicationName} dosage schedule. Please advise at your earliest convenience."
              </Text>
            </View>
            <TouchableOpacity
              style={styles.actionBtn}
              onPress={() => showToast(`Message from ${patient.patientName} sent successfully! ${patient.assignedDoctor} will review and respond shortly.`)}
            >
              <Ionicons name="send" size={16} color="#fff" style={{ marginRight: 8 }} />
              <Text style={styles.actionBtnText}>Send Message to Doctor</Text>
            </TouchableOpacity>
          </View>
        </View>
      );
    }

    // ── Plain text bubble ───────────────────────────────────────────────────
    return (
      <View style={isUser ? styles.userRow : styles.botRow}>
        {!isUser && (
          <View style={styles.botAvatar}><Ionicons name="medkit" size={16} color="#fff" /></View>
        )}
        <View style={isUser ? styles.userBubble : styles.botBubble}>
          <Text style={isUser ? styles.userText : styles.botText}>{item.text}</Text>
        </View>
      </View>
    );
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // LAYOUT
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.body}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* ── Header ── */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatarWrapper}>
              <Animated.View style={[styles.glowRing, { transform: [{ scale: glowAnim }] }]} />
              <View style={styles.avatarCircle}>
                <Ionicons name="person" size={20} color="#0d9488" />
              </View>
              <View style={styles.onlineBadge} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Rai Clinic Portal</Text>
              <Text style={styles.headerSub}>{activePatient.assignedDoctor} · Follow-up AI</Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => setShowPatientSwitch(true)}
            >
              <Ionicons name="people-outline" size={22} color="#fff" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.headerIconBtn}
              onPress={() => { setTempApiKey(apiKey); setShowSettings(true); }}
            >
              <Ionicons name="settings-outline" size={22} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>

        {/* ── Patient Identity Strip ── */}
        <View style={styles.patientStrip}>
          <Ionicons name="person-circle-outline" size={16} color="#0d9488" />
          <Text style={styles.patientStripText}>
            {activePatient.patientName}  ·  ID: {activePatient.patientId}  ·  {activePatient.diagnosedCondition}
          </Text>
        </View>

        {/* ── Toast Banner ── */}
        {toastMessage && (
          <Animated.View style={[styles.toast, { opacity: toastOpacity }]}>
            <Ionicons name="checkmark-circle" size={20} color="#0d9488" />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </Animated.View>
        )}

        {/* ── Quick Chips ── */}
        <View style={styles.chipsBar}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsScroll}>
            {QUICK_ACTIONS.map((label, i) => (
              <TouchableOpacity key={i} style={styles.chip} onPress={() => handleSend(label)}>
                <Text style={styles.chipText}>{label}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* ── Message List (flex:1) ── */}
        <View style={styles.listWrapper}>
          <FlatList
            ref={flatListRef}
            data={messages}
            keyExtractor={item => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.listContent}
            onContentSizeChange={scrollToBottom}
            onLayout={scrollToBottom}
            keyboardShouldPersistTaps="handled"
          />

          {/* Typing indicator */}
          {isTyping && (
            <View style={styles.typingRow}>
              <View style={styles.botAvatar}><Ionicons name="medkit" size={14} color="#fff" /></View>
              <View style={styles.typingBubble}>
                <Text style={styles.typingText}>AI is reviewing {activePatient.patientName}'s clinical record…</Text>
              </View>
            </View>
          )}

          {/* Voice spectrum overlay */}
          {isRecording && (
            <View style={styles.recordingOverlay}>
              <View style={styles.spectrum}>
                {barAnims.map((anim, i) => (
                  <Animated.View key={i} style={[styles.bar, { height: anim }]} />
                ))}
              </View>
              <Text style={styles.recordingLabel}>Listening to {activePatient.patientName}'s voice note…</Text>
              <TouchableOpacity style={styles.stopBtn} onPress={toggleRecording}>
                <Ionicons name="stop" size={18} color="#fff" />
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* ── Input Bar (pinned baseline) ── */}
        <View style={styles.inputBar}>
          <TextInput
            style={styles.input}
            placeholder={`Follow-up query for ${activePatient.patientName}…`}
            placeholderTextColor="#94a3b8"
            value={inputText}
            onChangeText={setInputText}
            onSubmitEditing={() => handleSend(inputText)}
            returnKeyType="send"
            blurOnSubmit={false}
          />
          {inputText.trim() ? (
            <TouchableOpacity style={styles.sendBtn} onPress={() => handleSend(inputText)}>
              <Ionicons name="send" size={19} color="#fff" />
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.sendBtn, isRecording && styles.sendBtnRec]}
              onPress={toggleRecording}
            >
              <Ionicons name={isRecording ? 'stop' : 'mic'} size={19} color="#fff" />
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>

      {/* ── Patient Switcher Modal ── */}
      <Modal visible={showPatientSwitch} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Select Active Patient</Text>
            {PATIENT_REGISTRY.map((p) => (
              <TouchableOpacity
                key={p.patientId}
                style={[
                  styles.patientOption,
                  p.patientId === activePatient.patientId && styles.patientOptionActive,
                ]}
                onPress={() => {
                  setActivePatient(p);
                  setShowPatientSwitch(false);
                }}
              >
                <View>
                  <Text style={styles.patientOptionName}>{p.patientName}</Text>
                  <Text style={styles.patientOptionMeta}>{p.patientId}  ·  {p.diagnosedCondition}</Text>
                </View>
                {p.patientId === activePatient.patientId && (
                  <Ionicons name="checkmark-circle" size={20} color="#0d9488" />
                )}
              </TouchableOpacity>
            ))}
            <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowPatientSwitch(false)}>
              <Text style={styles.cancelText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* ── Settings Modal ── */}
      <Modal visible={showSettings} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalBox}>
            <Text style={styles.modalTitle}>Portal Settings</Text>
            <Text style={styles.modalLabel}>Gemini API Key</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Paste your API key here"
              placeholderTextColor="#94a3b8"
              value={tempApiKey}
              onChangeText={setTempApiKey}
              secureTextEntry
            />
            <View style={styles.modalFooter}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setShowSettings(false)}>
                <Text style={styles.cancelText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveApiKey}>
                <Text style={styles.saveText}>Save Key</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
};

// ─── Root: desktop phone shell wrapper ───────────────────────────────────────
export default function App() {
  if (Platform.OS === 'web') {
    return (
      <View style={styles.webRoot}>
        <View style={styles.phoneShell}>
          <AppContent />
        </View>
      </View>
    );
  }
  return <AppContent />;
}

// ═══════════════════════════════════════════════════════════════════════════════
// STYLES
// ═══════════════════════════════════════════════════════════════════════════════
const styles = StyleSheet.create({
  // ── Web shell ──────────────────────────────────────────────────────────────
  webRoot: {
    flex: 1,
    backgroundColor: '#e2e8f0',
    justifyContent: 'center',
    alignItems: 'center',
  },
  phoneShell: {
    width: 420,
    height: 820,
    borderRadius: 24,
    borderWidth: 6,
    borderColor: '#334155',
    overflow: 'hidden',
    backgroundColor: '#fff',
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 24 },
    shadowOpacity: 0.35,
    shadowRadius: 40,
    elevation: 24,
  },

  // ── Core layout ────────────────────────────────────────────────────────────
  safeArea: { flex: 1, backgroundColor: '#0d9488' },
  body: { flex: 1, flexDirection: 'column', backgroundColor: '#f8fafc' },

  // ── Header ────────────────────────────────────────────────────────────────
  header: {
    backgroundColor: '#0d9488',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingTop: Platform.OS === 'android' ? 42 : 14,
    paddingBottom: 14,
  },
  headerLeft:    { flexDirection: 'row', alignItems: 'center' },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  headerIconBtn: { padding: 5 },
  avatarWrapper: {
    width: 46, height: 46,
    justifyContent: 'center', alignItems: 'center',
    marginRight: 11, position: 'relative',
  },
  glowRing: {
    position: 'absolute', width: 50, height: 50, borderRadius: 25,
    borderWidth: 2, borderColor: 'rgba(204,251,241,0.7)',
  },
  avatarCircle: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center',
  },
  onlineBadge: {
    position: 'absolute', bottom: 2, right: 2,
    width: 12, height: 12, borderRadius: 6,
    backgroundColor: '#4ade80', borderWidth: 2, borderColor: '#0d9488',
  },
  headerTitle: { color: '#fff',    fontSize: 17, fontWeight: '700' },
  headerSub:   { color: '#ccfbf1', fontSize: 12, fontWeight: '500', marginTop: 1 },

  // ── Patient identity strip ─────────────────────────────────────────────────
  patientStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#f0fdfa',
    borderBottomWidth: 1,
    borderBottomColor: '#ccfbf1',
    paddingHorizontal: 14,
    paddingVertical: 7,
  },
  patientStripText: {
    color: '#0f766e', fontSize: 11, fontWeight: '600',
    marginLeft: 6, flex: 1,
  },

  // ── Toast ──────────────────────────────────────────────────────────────────
  toast: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#f0fdfa',
    borderWidth: 1, borderColor: '#5eead4',
    borderRadius: 12, padding: 11,
    marginHorizontal: 14, marginTop: 10,
    zIndex: 99,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.1, shadowRadius: 6,
    elevation: 8,
  },
  toastText: { color: '#0f766e', fontSize: 13, fontWeight: '600', marginLeft: 8, flex: 1 },

  // ── Chips ──────────────────────────────────────────────────────────────────
  chipsBar: { backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#e2e8f0' },
  chipsScroll: { paddingHorizontal: 12, paddingVertical: 10 },
  chip: {
    backgroundColor: '#f0fdfa', borderWidth: 1, borderColor: '#99f6e4',
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 7, marginHorizontal: 4,
  },
  chipText: { color: '#0d9488', fontSize: 13, fontWeight: '600' },

  // ── List ───────────────────────────────────────────────────────────────────
  listWrapper:  { flex: 1, position: 'relative' },
  listContent:  { padding: 14, paddingBottom: 20 },

  // Typing
  typingRow: { flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 14, paddingBottom: 10 },
  typingBubble: {
    backgroundColor: '#fff', borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 16, borderBottomLeftRadius: 4,
    paddingHorizontal: 13, paddingVertical: 9, maxWidth: '82%',
  },
  typingText: { color: '#94a3b8', fontSize: 13, fontStyle: 'italic' },

  // Voice recording overlay
  recordingOverlay: {
    position: 'absolute', bottom: 10, left: 14, right: 14,
    backgroundColor: '#cffafe', borderRadius: 14,
    borderWidth: 1, borderColor: '#67e8f9',
    paddingHorizontal: 14, paddingVertical: 12,
    flexDirection: 'row', alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1, shadowRadius: 8, elevation: 6,
  },
  spectrum: { flexDirection: 'row', alignItems: 'center', height: 50, gap: 4 },
  bar:      { width: 5, backgroundColor: '#0891b2', borderRadius: 3 },
  recordingLabel: { flex: 1, color: '#0891b2', fontSize: 12, fontWeight: '600', marginLeft: 10 },
  stopBtn: { backgroundColor: '#ef4444', padding: 8, borderRadius: 18 },

  // ── Input bar ─────────────────────────────────────────────────────────────
  inputBar: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff',
    borderTopWidth: 1, borderTopColor: '#e2e8f0',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  input: {
    flex: 1, backgroundColor: '#f1f5f9',
    borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 22, paddingHorizontal: 15, paddingVertical: 9,
    fontSize: 14, color: '#334155', marginRight: 9, maxHeight: 90,
  },
  sendBtn:    { width: 42, height: 42, borderRadius: 21, backgroundColor: '#0d9488', justifyContent: 'center', alignItems: 'center' },
  sendBtnRec: { backgroundColor: '#ef4444' },

  // ── Message bubbles ────────────────────────────────────────────────────────
  userRow: { flexDirection: 'row', justifyContent: 'flex-end',   marginBottom: 14 },
  botRow:  { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'flex-end', marginBottom: 14 },
  botAvatar: {
    width: 30, height: 30, borderRadius: 15,
    backgroundColor: '#0d9488', justifyContent: 'center', alignItems: 'center', marginRight: 8,
  },
  userBubble: {
    backgroundColor: '#0d9488', borderRadius: 18, borderBottomRightRadius: 4,
    paddingHorizontal: 15, paddingVertical: 10, maxWidth: '80%',
  },
  botBubble: {
    backgroundColor: '#fff', borderRadius: 18, borderBottomLeftRadius: 4,
    paddingHorizontal: 15, paddingVertical: 10, maxWidth: '80%',
    borderWidth: 1, borderColor: '#e2e8f0',
  },
  userText: { color: '#fff',    fontSize: 14, lineHeight: 21 },
  botText:  { color: '#334155', fontSize: 14, lineHeight: 21 },

  // ── Widget cards ───────────────────────────────────────────────────────────
  card: {
    backgroundColor: '#fff', borderRadius: 16, borderBottomLeftRadius: 4,
    borderWidth: 1, borderColor: '#e2e8f0', padding: 15, width: 275,
  },
  badgeRow:    { marginBottom: 8 },
  badge:       { alignSelf: 'flex-start', backgroundColor: '#fef9c3', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3 },
  badgeText:   { color: '#a16207', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  cardLabel:   { color: '#0d9488', fontSize: 11, fontWeight: '800', textTransform: 'uppercase', letterSpacing: 0.7, marginBottom: 6 },
  cardPatientId:{ color: '#94a3b8', fontSize: 11, marginBottom: 6 },
  cardTitle:   { color: '#1e293b', fontSize: 17, fontWeight: '700', marginBottom: 2 },
  cardSub:     { color: '#64748b', fontSize: 12, marginBottom: 12, lineHeight: 17 },
  conditionTag:{ color: '#475569', fontSize: 12, fontStyle: 'italic', marginBottom: 12 },
  tagsRow:     { flexDirection: 'row', gap: 8, marginBottom: 10 },
  tag:         { flexDirection: 'row', alignItems: 'center', backgroundColor: '#f0fdfa', borderRadius: 8, paddingHorizontal: 9, paddingVertical: 5 },
  tagText:     { color: '#0d9488', fontSize: 12, fontWeight: '600', marginLeft: 4 },
  feeRow:      { flexDirection: 'row', alignItems: 'center', marginBottom: 14 },
  feeText:     { color: '#64748b', fontSize: 12 },
  actionBtn:   { backgroundColor: '#0d9488', borderRadius: 11, paddingVertical: 11, flexDirection: 'row', justifyContent: 'center', alignItems: 'center' },
  actionBtnDone:{ backgroundColor: '#10b981' },
  actionBtnText:{ color: '#fff', fontSize: 14, fontWeight: '700' },

  // Medicine rows
  medItem:   { borderBottomWidth: 1, borderBottomColor: '#f1f5f9', paddingBottom: 11, marginBottom: 11 },
  medHeader: { flexDirection: 'row', alignItems: 'center', marginBottom: 5 },
  medDot:    { width: 7, height: 7, borderRadius: 4, backgroundColor: '#0d9488', marginRight: 7 },
  medName:   { color: '#1e293b', fontSize: 14, fontWeight: '700', flex: 1 },
  medDetail: { flexDirection: 'row', alignItems: 'flex-start', paddingLeft: 14, marginBottom: 3 },
  medDose:   { color: '#475569', fontSize: 12, fontWeight: '500', flex: 1 },
  medTiming: { color: '#64748b', fontSize: 12, flex: 1 },
  medPurpose:{ color: '#94a3b8', fontSize: 11, fontStyle: 'italic', paddingLeft: 14, marginTop: 2 },

  // Outbox draft
  draftBox: {
    backgroundColor: '#f8fafc', borderWidth: 1, borderColor: '#e2e8f0',
    borderRadius: 10, padding: 11, marginBottom: 13,
  },
  draftText: { color: '#475569', fontSize: 13, fontStyle: 'italic', lineHeight: 19 },

  // ── Modals ─────────────────────────────────────────────────────────────────
  modalOverlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', justifyContent: 'center', alignItems: 'center' },
  modalBox: {
    backgroundColor: '#fff', width: 340, borderRadius: 16, padding: 22,
    shadowColor: '#000', shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2, shadowRadius: 20, elevation: 20,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: '#1e293b', marginBottom: 16 },
  modalLabel: { fontSize: 13, color: '#64748b', fontWeight: '500', marginBottom: 7 },
  modalInput: {
    borderWidth: 1, borderColor: '#cbd5e1', borderRadius: 9,
    paddingHorizontal: 13, paddingVertical: 10,
    fontSize: 14, color: '#334155', marginBottom: 20,
  },
  modalFooter: { flexDirection: 'row', justifyContent: 'flex-end', gap: 10 },

  // Patient option rows
  patientOption: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 12, paddingHorizontal: 4,
    borderBottomWidth: 1, borderBottomColor: '#f1f5f9',
  },
  patientOptionActive: { backgroundColor: '#f0fdfa', borderRadius: 10, paddingHorizontal: 10 },
  patientOptionName:   { color: '#1e293b', fontSize: 15, fontWeight: '700', marginBottom: 3 },
  patientOptionMeta:   { color: '#64748b', fontSize: 11 },

  cancelBtn:  { paddingVertical: 10, paddingHorizontal: 16, borderRadius: 8, marginTop: 12 },
  cancelText: { color: '#64748b', fontSize: 14, fontWeight: '600', textAlign: 'center' },
  saveBtn:    { backgroundColor: '#0d9488', paddingVertical: 10, paddingHorizontal: 22, borderRadius: 8 },
  saveText:   { color: '#fff', fontSize: 14, fontWeight: '700' },
});
