# Currency rate sources

Each source records a pair, observed direction, provider, polling interval and enabled flag. Its successful cursor advances in the same database transaction as its observations. Independent sources on one pair can use different intervals. A disabled source retains its history and cursor. The Billing upgrade extracts sources from the original settings and historical rows. Only the matching configured provider and direction inherit a cursor or an enabled schedule.
