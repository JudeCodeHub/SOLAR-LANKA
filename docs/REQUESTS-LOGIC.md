# Product logic

The agreed rules for each dashboard section: how it works and how it should behave. Every new decision is added here.

## Requests

The dashboard section where a company receives customer requests and sends quotations.

### Tabs

| Tab | What it holds |
| --- | --- |
| New | No quotation work started |
| In progress | Work started: draft, waiting for the customer, expired, withdrawn or declined |
| Accepted | The customer accepted the quotation, whether or not the request was closed afterwards |
| Closed | Closed or cancelled without a sale, or cancelled after acceptance |

### How a request moves

- Opening a new request marks it as viewed. It stays in **New**.
- The first change in the quotation editor moves it to **In progress**.
- Customer acceptance moves it to **Accepted**.
- **Close request** moves it to **Closed**, unless the quotation was accepted.

### Quotation rules

- Issuing needs at least one item, system size, warranty, exclusions and validity.
- A draft can be saved without items.
- A new price opened with **Change price** or **Quote again** and closed without any change is discarded, and the issued price is shown again.
- An open quotation can have its price changed or be withdrawn.
- An expired or withdrawn quotation can be quoted again, with the earlier details filled in.
- A declined quotation cannot be quoted again.
- After acceptance, no new price can be created or issued, and the accepted price is shown ahead of any draft.
- An accepted quotation document carries no "Accepted" label. Other labels, such as "Expired" or "Superseded", stay.
- A quotation can be viewed and downloaded as a PDF here and in Payments. The download button is an icon only.

### Open points (noted 30 December 2026, not yet fixed)

1. A declined quotation stays in **In progress** until the company closes the request.
   Possible fix: move it to **Closed** automatically.
2. **Close request** still shows on accepted jobs, although the job stays in **Accepted**.
   Possible fix: remove the button for accepted jobs.

Revisit both when the customer mobile app, which handles accepting and declining, is built.

### Where the rules live

- Tabs: `company-web/src/components/dashboard/enquiries/EnquiryInbox.tsx`
- Quotation screen: `company-web/src/components/dashboard/QuotationSection.tsx`
- Server rules: `backend/src/quotations/`

In the code, a request is still called an "enquiry".

## Payments

Called **Quotations** until 30 December 2026. Accepted quotations and the money received against them.

### How it works (built 30 December 2026, not yet checked in a browser)

- Only **accepted** quotations are listed. Everything still in progress is seen in Requests.
- A quotation stays listed after its request is closed.
- Selecting a row never goes to the Requests page. Its payments open in a popup, with **View quotation**, which has a download icon.
- Columns: customer (with district), total, received, due, status. Newest accepted first.
- The document shows no status stamp here: every quotation listed is accepted.
- A full-width register table, deliberately unlike Requests.
- Search by customer name or district.
- Wording: use "Accepted". Never "Won".

### Payment tracking (built 30 December 2026, not yet checked in a browser)

- Customers pay in two stages: an **advance** first, and the **balance** after the work is finished.
- Payments will show the accepted amount and track both payments.
- The company only records payments. The website does not collect money.
- **Later, with the mobile app:** add a payment gateway so the customer can pay in the app, and those payments are recorded automatically. Manual entry stays for bank, cash and cheque. Still to decide: the payment provider, who receives the money and who pays the fee.
- A payment cannot be more than the amount due or dated in the future. A payment entered by mistake can be removed.
- A job reads **Unpaid** until any money is received, then **Part paid**, then **Paid in full**.
- Quotations issued before this have no advance printed on them; the page treats their advance as 50%.
- A job whose installation steps are all completed, but which is not fully paid, reads **Payment due**.
- Inside the **Payment due** badge, such as "Payment due · 12 days", the page shows the days since the last installation step was completed, counted in Sri Lanka dates.
- Each recorded payment has a downloadable **receipt** (PDF) showing the amount, date, method, received to date and balance remaining.
- No cancelled status is needed: a customer cannot withdraw a request once the company has started a quotation.
- The advance is a **percentage written on the quotation**, so the customer sees it before accepting.
- The percentage is pre-filled with **50%** on a new quotation and can be changed before issuing.
- Layout: no totals across quotations (sales figures belong in Overview); search with a filter dropdown beside it (All, Unpaid, Part paid, Payment due, Paid in full), and one numbered row per job. No filter tabs and no counts. Selecting a row shows its payments.
- Each payment records the amount, date and method (cash, bank transfer or cheque), with an optional reference number.
- The customer sees the payment status in the mobile app, view only. Only the company records payments.

## Communication with the customer

- The customer uses the mobile app (not built yet); the company uses the website.
- Flow: request, quotation, accept or decline, site visit, installation, support case.
- Messages between customer and company exist only in support cases.
- Before acceptance there is no way to ask a customer a question, except by email.

To build with the mobile app (not built yet): the customer gives a phone number with the request, and the company sees it on the request and calls.

## Mobile app (to discuss later)

How the customer app works is not decided. Ask before assuming anything about it, and note the answer here.

Waiting for that discussion:

- Paying in the app through a payment gateway (see Payments).
- Showing the customer their payment status, view only (agreed, see Payments).
- The customer's phone number on a request (agreed, see Communication).
- Accepting and declining a quotation.
- A declined quotation staying in **In progress**, and **Close request** showing on accepted jobs (see Requests).
