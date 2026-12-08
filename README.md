# গ্যাস সিলিন্ডার ম্যানেজার

## Local setup

1. Node.js 18 বা নতুন সংস্করণ ইনস্টল করুন।
2. Firebase project তৈরি করে Authentication-এর Email/Password provider চালু করুন।
3. `.env.example` থেকে `.env.local` তৈরি করুন এবং Firebase web config লিখুন।
4. Firebase CLI ইনস্টল করুন: `npm install -g firebase-tools`
5. `npm install`
6. `npm run dev`

## Firebase deployment

```bash
firebase login
firebase use --add
firebase deploy --only firestore:rules,hosting
```

Firestore Rules tenant-wise কাস্টমার, লেনদেন, ব্র্যান্ড, ইনভেন্টরি, সাপ্লায়ার, ক্রয় এবং সাপ্লায়ার পেমেন্টের তথ্য পড়া/লেখা সীমাবদ্ধ করে। ইনভেন্টরিতে ক্রয়ের সংখ্যা ও পাইকারী ক্রয়মূল্য দিলে মোট ক্রয়মূল্য স্বয়ংক্রিয়ভাবে হিসাব হয়; সংরক্ষণে স্টক, পাইকারী/খুচরা মূল্য এবং সাপ্লায়ারের বকেয়া আপডেট হয়। সাপ্লায়ার তালিকার “লেজার দেখুন” থেকে ক্রয়, পরিশোধ এবং বর্তমান বকেয়া দেখা ও পরিশোধ যোগ করা যায়।

## PWA

অ্যাপটি standalone PWA হিসেবে ইনস্টল করা যাবে। Manifest, অ্যাপ আইকন এবং service worker production build-এর মাধ্যমে প্রকাশিত হবে। Chrome/Edge বা Android থেকে HTTPS অবস্থায় ইনস্টল করতে হবে। iPhone/Safari-তে Share > Add to Home Screen ব্যবহার করুন।
