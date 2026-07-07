import React, { useState } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  FlatList, 
  TextInput, 
  TouchableOpacity, 
  SafeAreaView, 
  KeyboardAvoidingView, 
  Platform 
} from 'react-native';
import { Phone, MoreVertical, Mic, MicOff, Send, User, Calendar } from 'lucide-react-native';
import { theme } from '../theme';

// Initial dummy data
const INITIAL_MESSAGES = [
  { id: '1', text: 'Hello! I am Rai, your clinic AI assistant. How can I help you today?', sender: 'ai' },
];

export const ChatScreen = () => {
  const [messages, setMessages] = useState(INITIAL_MESSAGES);
  const [inputText, setInputText] = useState('');
  const [isRecording, setIsRecording] = useState(false);

  const handleSend = () => {
    if (!inputText.trim()) return;

    const newMessage = {
      id: Date.now().toString(),
      text: inputText,
      sender: 'user',
    };
    
    setMessages(prev => [...prev, newMessage]);
    setInputText('');

    // Simulate AI response and contextual keyword check
    setTimeout(() => {
      const isBooking = newMessage.text.toLowerCase().includes('book') || newMessage.text.toLowerCase().includes('appointment');
      
      const aiResponse = {
        id: (Date.now() + 1).toString(),
        text: isBooking 
          ? "I can help you with that. Here is an available slot:" 
          : "I understand. Please tell me more about your symptoms.",
        sender: 'ai',
        isBookingContext: isBooking,
        bookingDetails: isBooking ? {
          doctorName: 'Dr. Sarah Jenkins',
          date: 'Oct 24, 2026',
          time: '10:00 AM',
          confirmed: false
        } : null
      };
      setMessages(prev => [...prev, aiResponse]);
    }, 1000);
  };

  const confirmBooking = (messageId) => {
    setMessages(prev => prev.map(msg => {
      if (msg.id === messageId && msg.bookingDetails) {
        return {
          ...msg,
          bookingDetails: { ...msg.bookingDetails, confirmed: true }
        };
      }
      return msg;
    }));
  };

  const renderMessage = ({ item }) => {
    const isUser = item.sender === 'user';
    
    return (
      <View style={[
        styles.messageWrapper, 
        isUser ? styles.messageWrapperUser : styles.messageWrapperAi
      ]}>
        <View style={[
          styles.messageBubble,
          isUser ? styles.messageBubbleUser : styles.messageBubbleAi
        ]}>
          <Text style={[styles.messageText, isUser ? styles.messageTextUser : styles.messageTextAi]}>
            {item.text}
          </Text>
        </View>

        {item.isBookingContext && item.bookingDetails && (
          <View style={styles.bookingCard}>
            <View style={styles.bookingHeader}>
              <Calendar color={theme.colors.primary.default} size={20} />
              <Text style={styles.bookingTitle}>Appointment Details</Text>
            </View>
            <Text style={styles.bookingDetailText}>Doctor: {item.bookingDetails.doctorName}</Text>
            <Text style={styles.bookingDetailText}>Date: {item.bookingDetails.date}</Text>
            <Text style={styles.bookingDetailText}>Time: {item.bookingDetails.time}</Text>
            
            <TouchableOpacity 
              style={[
                styles.confirmButton, 
                item.bookingDetails.confirmed && styles.confirmButtonSuccess
              ]}
              onPress={() => confirmBooking(item.id)}
              disabled={item.bookingDetails.confirmed}
            >
              <Text style={styles.confirmButtonText}>
                {item.bookingDetails.confirmed ? 'Booking Confirmed' : 'Confirm Booking'}
              </Text>
            </TouchableOpacity>
          </View>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView 
        style={styles.container} 
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Top Sticky Navigation */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <View style={styles.avatarContainer}>
              <User color={theme.colors.primary.default} size={24} />
              <View style={styles.onlineBadge} />
            </View>
            <View>
              <Text style={styles.headerTitle}>Rai Clinic AI</Text>
              <Text style={styles.headerSubtitle}>Online</Text>
            </View>
          </View>
          <View style={styles.headerRight}>
            <TouchableOpacity style={styles.iconButton}>
              <Phone color="#fff" size={24} />
            </TouchableOpacity>
            <TouchableOpacity style={styles.iconButton}>
              <MoreVertical color="#fff" size={24} />
            </TouchableOpacity>
          </View>
        </View>

        {/* Dynamic Message Stream */}
        <FlatList
          data={messages}
          keyExtractor={item => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.messageList}
          showsVerticalScrollIndicator={false}
        />

        {/* Input Navigation Bar */}
        <View style={styles.inputContainer}>
          <TextInput
            style={styles.textInput}
            placeholder="Type a message..."
            placeholderTextColor={theme.colors.neutral.text}
            value={inputText}
            onChangeText={setInputText}
            multiline
          />
          
          {inputText.trim().length === 0 ? (
            <TouchableOpacity 
              style={styles.actionButton}
              onPress={() => setIsRecording(!isRecording)}
            >
              {isRecording ? (
                <MicOff color={theme.colors.primary.default} size={24} />
              ) : (
                <Mic color={theme.colors.neutral.text} size={24} />
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity 
              style={[styles.actionButton, styles.sendButton]}
              onPress={handleSend}
            >
              <Send color="#fff" size={20} />
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: theme.colors.neutral.header,
  },
  container: {
    flex: 1,
    backgroundColor: theme.colors.primary.background,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: theme.spacing.md,
    paddingVertical: theme.spacing.sm,
    backgroundColor: theme.colors.neutral.header,
    borderBottomWidth: 1,
    borderBottomColor: theme.colors.neutral.border,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  avatarContainer: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: theme.colors.primary.background,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  onlineBadge: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#10b981', // green indicator
    borderWidth: 2,
    borderColor: theme.colors.neutral.header,
  },
  headerTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  headerSubtitle: {
    color: '#10b981',
    fontSize: 12,
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
  },
  iconButton: {
    padding: theme.spacing.xs,
  },
  messageList: {
    padding: theme.spacing.md,
    gap: theme.spacing.md,
  },
  messageWrapper: {
    width: '100%',
    flexDirection: 'column',
    marginBottom: theme.spacing.md,
  },
  messageWrapperUser: {
    alignItems: 'flex-end',
  },
  messageWrapperAi: {
    alignItems: 'flex-start',
  },
  messageBubble: {
    maxWidth: '80%',
    padding: theme.spacing.md,
    borderRadius: theme.borderRadius.card,
  },
  messageBubbleUser: {
    backgroundColor: theme.colors.primary.default, // Teal bg
    borderBottomRightRadius: 4,
  },
  messageBubbleAi: {
    backgroundColor: '#fff', // White bg
    borderWidth: 1,
    borderColor: theme.colors.neutral.border, // Gray border
    borderBottomLeftRadius: 4,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 22,
  },
  messageTextUser: {
    color: '#fff',
  },
  messageTextAi: {
    color: theme.colors.neutral.header, // charcoal text
  },
  bookingCard: {
    marginTop: theme.spacing.sm,
    width: '85%',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: theme.colors.neutral.border,
    borderRadius: theme.borderRadius.card,
    padding: theme.spacing.md,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.05,
    shadowRadius: 4,
    elevation: 2,
  },
  bookingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing.sm,
    marginBottom: theme.spacing.sm,
  },
  bookingTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.neutral.header,
  },
  bookingDetailText: {
    fontSize: 14,
    color: theme.colors.neutral.text,
    marginBottom: 4,
  },
  confirmButton: {
    marginTop: theme.spacing.md,
    backgroundColor: theme.colors.primary.default,
    paddingVertical: theme.spacing.sm,
    borderRadius: theme.borderRadius.pill,
    alignItems: 'center',
  },
  confirmButtonSuccess: {
    backgroundColor: '#10b981', // Success green
  },
  confirmButtonText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing.sm,
    paddingHorizontal: theme.spacing.md,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: theme.colors.neutral.border,
    gap: theme.spacing.sm,
  },
  textInput: {
    flex: 1,
    minHeight: 40,
    maxHeight: 100,
    backgroundColor: theme.colors.primary.background,
    borderRadius: theme.borderRadius.pill,
    paddingHorizontal: theme.spacing.md,
    paddingTop: Platform.OS === 'ios' ? 10 : 8,
    paddingBottom: Platform.OS === 'ios' ? 10 : 8,
    color: theme.colors.neutral.header,
    fontSize: 15,
  },
  actionButton: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 22,
  },
  sendButton: {
    backgroundColor: theme.colors.primary.default,
  }
});
