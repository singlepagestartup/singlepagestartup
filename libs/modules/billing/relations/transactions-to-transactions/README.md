# Transactions to Transactions

Each row identifies a source transaction, a target transaction and the reason they are linked.

| Variant           | Source                               | Target                                        |
| ----------------- | ------------------------------------ | --------------------------------------------- |
| `fulfilment`      | Recorded fact or posted movement     | Plan receiving `allocatedAmount`              |
| `origin`          | Copy, correction or matched movement | Original plan or recorded fact                |
| `settlement`      | Posted payment                       | Original reservation                          |
| `request-hold`    | Store-funded work payment            | Customer reservation for this request         |
| `allocation`      | Assigned portion                     | Original payment                              |
| `refund`          | Refund                               | Original payment                              |
| `movement`        | Wallet operation                     | Additional transfer in the exchange           |
| `charge`          | Wallet operation                     | Fee                                           |
| `charge-movement` | Wallet operation                     | The same fee when money moved between wallets |

Journal links are private on both endpoints. Only a fulfilment carries a positive allocated amount. One fact can serve several plans and a plan can have multiple fulfilments.

For ordered movements and fees, `orderIndex` preserves their position in the accepted operation. The Billing service reads the transaction amounts and follows the wallet and currency relations to produce the receipt.
