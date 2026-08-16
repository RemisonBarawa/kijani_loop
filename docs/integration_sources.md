# Verified Integration References

Kijani Loop’s M-Pesa adapter uses Safaricom’s M-Pesa API platform because the official service describes API support for payment receipts, automated B2C disbursements, and reversals. The current mobile implementation creates a settlement ledger first and only requests an STK collection when the user explicitly initiates it. [1]

Phone verification is configured through Africa’s Talking because its official platform advertises SMS and USSD products for African developer integrations. [2]

The native logistics map uses the Expo-supported `react-native-maps` module. Expo’s local documentation confirms that it uses Google Maps on Android and Apple Maps or Google Maps on iOS, and does not require additional setup in Expo Go. A restricted Google Maps key is still needed for a production binary. [3]

## References

[1]: https://www.safaricom.co.ke/main-mpesa/m-pesa-services/do-more-with-m-pesa/m-pesa-api "Safaricom M-Pesa API"
[2]: https://africastalking.com/ "Africa’s Talking communication APIs"
[3]: https://docs.expo.dev/versions/latest/sdk/map-view/ "Expo Maps documentation"
