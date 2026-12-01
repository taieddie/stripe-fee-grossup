import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  calculateGrossUp,
  calculateProratedLateFee,
  compareProcessors,
} from '../dist/index.js'

describe('stripe-fee-grossup', () => {
  it('grosses up a $1,500 domestic US card invoice so net payout is exact $1,500.00', () => {
    const res = calculateGrossUp({ amount: 1500, method: 'us_card', mode: 'pass_to_client' })
    assert.equal(res.clientTotal, 1545.11)
    assert.equal(res.passThroughFee, 45.11)
    assert.equal(res.processingFee, 45.11)
    assert.equal(res.netPayout, 1500)
  })

  it('respects the $5.00 ACH Direct Debit cap above $625', () => {
    const res = calculateGrossUp({ amount: 2500, method: 'ach_debit', mode: 'pass_to_client' })
    assert.equal(res.clientTotal, 2505)
    assert.equal(res.processingFee, 5)
    assert.equal(res.netPayout, 2500)
  })

  it('compares Stripe, Square, and PayPal on $1,000', () => {
    const rows = compareProcessors(1000, 'absorb_fee')
    const byId = new Map(rows.map((r) => [r.schedule.id, r]))
    assert.equal(byId.get('ach_debit')?.processingFee, 5)
    assert.equal(byId.get('us_card')?.processingFee, 29.3)
    assert.equal(byId.get('square_invoices_free')?.processingFee, 33.3)
    assert.equal(byId.get('paypal_checkout_us')?.processingFee, 35.39)
  })

  it('prorates 1.5%/mo overdue interest over 30 days', () => {
    const late = calculateProratedLateFee({
      principalAmount: 2000,
      monthlyRatePercent: 1.5,
      daysOverdue: 30,
    })
    assert.equal(late.accruedInterest, 29.59)
    assert.equal(late.updatedTotal, 2029.59)
  })
})
