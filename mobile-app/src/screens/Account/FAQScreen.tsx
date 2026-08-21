import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { RootScreenProps } from '../../navigation/types';

const FAQS: Array<{ question: string; answer: string }> = [
  {
    question: 'What time will my order be delivered?',
    answer:
      'Orders placed before 9 PM are delivered the next day by 7:00 AM. Orders placed after 9 PM are delivered the following day.',
  },
  {
    question: 'How do I pause or cancel a subscription?',
    answer:
      "Go to the Subscriptions tab, find the item, and tap Pause or the delete icon to cancel it. You can resume a paused subscription anytime.",
  },
  {
    question: 'What payment methods are supported?',
    answer: 'You can pay using your in-app wallet. Add money to your wallet from the Wallet tab.',
  },
  {
    question: 'Can I change my delivery address?',
    answer: 'Yes — go to Account > Address info & updates to add, remove, or switch your delivery address.',
  },
  {
    question: 'What if a product is missing or damaged?',
    answer: 'Contact us from Account > Contact Us or raise a ticket from Account > In app chat and ticket tracking, and our team will resolve it.',
  },
];

function FAQScreen({ navigation }: RootScreenProps<'FAQ'>) {
  const [openIndex, setOpenIndex] = useState<number | null>(null);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={8} style={styles.headerIconButton}>
          <Text style={styles.backIcon}>‹</Text>
        </Pressable>
        <Text style={styles.title}>FAQs</Text>
        <View style={styles.headerIconButton} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {FAQS.map((faq, index) => {
          const isOpen = openIndex === index;
          return (
            <Pressable
              key={faq.question}
              style={styles.item}
              onPress={() => setOpenIndex(isOpen ? null : index)}
            >
              <View style={styles.questionRow}>
                <Text style={styles.question}>{faq.question}</Text>
                <Text style={styles.chevron}>{isOpen ? '−' : '+'}</Text>
              </View>
              {isOpen ? <Text style={styles.answer}>{faq.answer}</Text> : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 12,
    paddingBottom: 12,
  },
  headerIconButton: {
    width: 32,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backIcon: {
    fontSize: 26,
    fontWeight: '700',
    color: '#111827',
  },
  title: {
    fontSize: 17,
    fontWeight: '700',
    color: '#111827',
  },
  content: {
    paddingHorizontal: 24,
    paddingBottom: 32,
  },
  item: {
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#f3f4f6',
  },
  questionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  question: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
    color: '#111827',
    marginRight: 12,
  },
  chevron: {
    fontSize: 18,
    fontWeight: '700',
    color: '#2563eb',
  },
  answer: {
    marginTop: 10,
    fontSize: 13,
    color: '#6b7280',
    lineHeight: 20,
  },
});

export default FAQScreen;
