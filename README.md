# stripe-fee-grossup

Zero-dependency TypeScript/ESM library for exact reverse processing fee gross-up math, `$5.00`-capped ACH Direct Debit modeling, payment processor comparisons (Stripe vs. Square vs. PayPal), and prorated overdue invoice interest.

Interactive web calculator & free invoice PDF builder: [easypayrequest.com/stripe-fee-calculator](https://easypayrequest.com/stripe-fee-calculator?utm_source=npm&utm_medium=plg&utm_campaign=stripe_fee_grossup)

## Install

```bash
npm install stripe-fee-grossup
```

## Quickstart

```ts
import {
  calculateGrossUp,
  calculateProratedLateFee,
  compareProcessors,
} from 'stripe-fee-grossup'

// 1. Reverse gross-up on $1,500 domestic US card (2.9% + $0.30)
// Client pays $1,545.11, processor deducts $45.11, net payout is $1,500.00
const card = calculateGrossUp({
  amount: 1500,
  method: 'us_card',
  mode: 'pass_to_client',
})

// 2. US ACH Direct Debit (0.8% capped at $5.00 above $625)
const ach = calculateGrossUp({
  amount: 2500,
  method: 'ach_debit',
  mode: 'pass_to_client',
})

// 3. Compare processors side by side on $1,000
const comparison = compareProcessors(1000, 'absorb_fee')

// 4. Prorate 1.5%/mo overdue interest across 30 days late
const late = calculateProratedLateFee({
  principalAmount: 2000,
  monthlyRatePercent: 1.5,
  daysOverdue: 30,
})
```

## Running Build & Tests

```bash
npm test
```

## License

MIT (maintained by [EasyPayRequest](https://easypayrequest.com))
