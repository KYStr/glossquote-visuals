// Editorial copy for the public site. These examples use the initial demo data,
// never a live workspace or a visitor's account.
export const guides = [
  {
    slug: 'restaurant-pos', project: 'ember',
    zh: {
      title: '餐飲 POS 系統怎麼比較？用一桌兩張單試點餐、出餐和結帳',
      description: '線上試用餐飲 POS 系統，用同桌加點核對口味加價、廚房出單與合併結帳。兩張單共 345 元，收 500 元應找 155 元。附現場試機的核對方式。',
      intro: '試用餐廳的點餐系統時，先替第 8 桌送一張單，再替同桌加點一份有口味加價的餐點。到廚房看兩張單能否分開出餐，回櫃檯看能否一次結清。兩張單應收 345 元，拿 500 元結帳，應找 155 元。',
      trial: '試用點餐系統',
      check: {
        caption: '第 8 桌的兩張單和找零（新台幣）',
        columns: ['項目','算法','金額'],
        rows: [
          ['月見牛丼','招牌原味',180],
          ['若雞唐揚','150 ＋ 15',165],
          ['合併結帳','180 ＋ 165',345],
          ['找零','500 − 345',155]
        ],
        tip: '試著只出第一道菜就結帳。這套示範會等唐揚雞也出餐，才讓櫃檯收款。'
      },
      heading: '第 8 桌加點了一份唐揚雞',
      steps: [
        ['先送第一張單', '在炭町選第 8 桌，點一份招牌原味的月見牛丼。打開「明細」，核對 180 元，按「送出訂單」。記下桌號和單號。'],
        ['再加點，核對口味價差', '仍選第 8 桌，點「若雞唐揚」的菜名，選明太子美乃滋。原價 150 元，加價 15 元，第二張單應為 165 元。送出後，確認兩張單的桌號相同、單號不同。'],
        ['先上一道菜，看看櫃檯', '切到「廚房」，找到牛丼那張單，依序按「接單」和「完成出餐」。開啟「後台」，在「桌況與收銀」選第 8 桌。唐揚雞還沒出餐，所以此時不能結帳。回廚房完成第二張單。'],
        ['兩張單一起收款', '回到第 8 桌，應收 180 ＋ 165 ＝ 345 元。在「實收現金」輸入 500，核對找零 155 元，再按「確認結帳」。到「後台」的「營收日報」核對這筆收款。試用只記錄模擬現金，不會扣款。']
      ],
      question: '比較不同的點餐系統，要把哪些結果記下來？',
      answer: '帶同一張測試單去試機，逐項記下加價是否跟著品項走、廚房能否辨認加點、漏出餐時收銀如何提醒，以及交班時能否查回原單。炭町示範的是桌邊點餐與現金收銀。若門市需要刷卡、電子發票或實體出單機，可請供應商另外用實機示範。',
      action: '到炭町試點第 8 桌'
    },
    en: {
      title: 'How to compare restaurant POS systems with two orders at one table',
      description: 'Try a restaurant POS with one table, two tickets and a paid extra. Check the kitchen queue, a combined NT$345 bill and NT$155 in change.',
      intro: 'Place an order, then add a dish with a paid extra at the same table. Check that the kitchen can serve each ticket separately and that the cashier can settle both together. The extra should appear exactly once on the bill.',
      trial: 'Try the restaurant POS',
      check: {
        caption: 'Table 8 · Two tickets and change (NT$)',
        columns: ['Item','Calculation','Amount'],
        rows: [
          ['Beef &amp; egg rice bowl','House style',180],
          ['Chicken karaage','150 + 15',165],
          ['Both tickets','180 + 165',345],
          ['Change','500 − 345',155]
        ],
        tip: 'Try settling the bill after serving just the bowl. This demo waits for the chicken to be served before the cashier can take payment.'
      },
      heading: 'Table 8 adds a side of chicken',
      steps: [
        ['Send the first ticket', 'In Sumimachi, select table 8 and add a beef and egg rice bowl, house style. Open the cart, check the NT$180 total and place the order. Note the table and ticket numbers.'],
        ['Add a dish with an extra', 'Stay at table 8. Tap Chicken karaage and select Pollock roe mayo. The dish costs NT$150 and the extra adds NT$15. Send the NT$165 order. Check that the table number matches and the ticket numbers differ.'],
        ['Serve just one ticket', 'In Kitchen, accept the rice bowl order and mark it served. Open Office, then select table 8 under Tables &amp; till. The till waits until the chicken is served. Return to Kitchen to accept and serve the second ticket.'],
        ['Settle both tickets', 'The combined bill is NT$180 + NT$165 = NT$345. Enter 500 under Cash received. Check for NT$155 in change, confirm payment and find the payment in Daily sales. This trial records fictional cash only.']
      ],
      question: 'What should I record when comparing systems?',
      answer: 'Repeat the same order with each system. Check the price of the extra, how the kitchen identifies a second ticket, how the till handles an unserved dish and whether the next shift can find the transaction. Ask vendors to demonstrate card readers, tax invoice support and physical printers separately if your restaurant needs them.',
      action: 'Try table 8 in Sumimachi'
    }
  },
  {
    slug: 'inventory-shortage', project: 'stockroom',
    zh: {
      title: '進銷存系統怎麼試？用一張銷貨單核對採購和庫存',
      description: '用一張 70 公斤的咖啡豆訂單試用進銷存系統。從下單、收貨到出貨，檢查在途量、可用量和安全庫存，算出該補 6 公斤還是 36 公斤。',
      intro: '客戶要 70 公斤曼特寧，倉庫有 64 公斤可用。只想交這張單，還缺 6 公斤。交貨後想再留 30 公斤，就要採購 36 公斤。小公司挑進銷存系統時，可以拿同一張訂單試兩次，看看採購和倉管人員各自會看到什麼。',
      trial: '試用進銷存系統',
      check: {
        caption: '只補足這張訂單，逐步核對庫存（公斤）',
        columns: ['操作後','現有','在途','缺貨'],
        rows: [
          ['接單 70 公斤',64,0,6],
          ['採購 6 公斤',64,6,6],
          ['收到 6 公斤',70,0,0],
          ['出貨 70 公斤',0,0,0]
        ],
        tip: '現有量是倉庫裡的貨。接單後，64 公斤已全數保留給這張單，能接新單的可用量是 0。'
      },
      heading: '用庫存管理系統追一張訂單，採購後為什麼還顯示缺貨？',
      steps: [
        ['找出可用量', '在新試用案例查印尼曼特寧（ID-008）。期初有 72 公斤，先前出貨 8 公斤，目前現有 64 公斤。沒有其他未出貨訂單保留這批貨，因此 64 公斤都可用。'],
        ['建立 70 公斤的銷貨單', '選一位範例客戶，加入同一批曼特寧。儲存後，64 公斤撥給這張單，可用量降到 0。貨還在倉庫裡，所以現有量仍是 64 公斤。'],
        ['開一張 6 公斤的採購單', '先別按收貨。採購單上有 6 公斤在途，倉庫仍只有 64 公斤，銷貨單也仍缺 6 公斤。這兩處的 6 公斤指的是同一批待補的貨，再開一張就會多買。'],
        ['收貨後回到原單', '在同一張採購單登記收貨，確認在途量回到 0。現有量升到 70 公斤，全部保留給原單，缺貨量變成 0。這時能交貨，但還沒有多的豆子能接下一張單。'],
        ['出貨並核對異動', '回到原銷貨單完成出貨，庫存會扣掉 70 公斤。查看這批貨的異動，應該看得到收貨加 6、出貨減 70，結餘為 0 公斤。']
      ],
      question: '補完缺口就達到安全庫存了嗎？',
      answer: '還沒。這批豆子的安全庫存是 30 公斤。從相同的期初狀態再試一次，把採購量改成 70 ＋ 30 − 64 ＝ 36 公斤。收貨後現有 100 公斤，出貨 70 公斤就剩 30 公斤。若原先的 6 公斤已在途中，確定會如期到貨，還要另補的只有 30 公斤。兩種算法都假設沒有其他訂單。',
      action: '打開合庫試算缺貨量'
    },
    en: {
      title: 'How much stock should you reorder for a short sales order?',
      description: 'Test an inventory system with a 70 kg coffee order. Track incoming and reserved quantities to decide whether to buy 6 kg or 36 kg.',
      intro: 'A customer wants 70 kg of Mandheling. With 64 kg available, you need 6 kg to fill this order. To keep 30 kg on hand afterwards, you need 36 kg. Try both scenarios in Stockroom to see what the buyer and the warehouse team each need to check.',
      trial: 'Try the inventory system',
      check: {
        caption: 'Stock levels when you buy just enough to fill the order (kg)',
        columns: ['After','On hand','In transit','Short'],
        rows: [
          ['Sale of 70 kg',64,0,6],
          ['Order 6 kg',64,6,6],
          ['Receive 6 kg',70,0,0],
          ['Ship 70 kg',0,0,0]
        ],
        tip: 'On hand counts the beans in the warehouse. The sale reserves all 64 kg, leaving nothing available for a new customer.'
      },
      heading: 'Why is the sales order still short after a purchase?',
      steps: [
        ['Check availability', 'Find Indonesia Mandheling (ID-008) in a fresh demo. An earlier shipment used 8 kg from the opening balance of 72 kg. No other open orders have reserved this batch, leaving 64 kg available.'],
        ['Enter a 70 kg sale', 'Choose a sample customer and add 70 kg of that batch. Saving the order reserves all 64 kg. Available stock falls to zero, but the physical balance stays at 64 kg.'],
        ['Order 6 kg', 'Pause before recording the receipt. The purchase shows 6 kg incoming. The warehouse still has 64 kg, and the sales order still shows a 6 kg shortage. One delivery will cover that gap. Ordering another 6 kg would double the purchase.'],
        ['Receive the delivery', 'Record receipt against that purchase. Incoming stock drops to zero. All 70 kg on hand are reserved for the sale. The shortage is gone, but no beans are available for a new order.'],
        ['Ship the order', 'Return to the sale and dispatch it. The ledger for this batch should show a receipt of 6 kg and a shipment of 70 kg, leaving zero on hand.']
      ],
      question: 'Does filling the order also replenish safety stock?',
      answer: 'This batch has a safety stock target of 30 kg. Start again with the same balances. Buy 70 + 30 − 64 = 36 kg. After receipt you have 100 kg. Shipping 70 kg leaves 30 kg on hand. If the original 6 kg are already on the way and will arrive in time, order just 30 kg more. Both examples assume there are no other orders.',
      action: 'Try the order in Stockroom'
    }
  },
  {
    slug: 'class-waitlist', project: 'kiln',
    zh: {
      title: '課程候補怎麼遞補？用兩人同行測試取消與補位',
      description: '陶藝課額滿後，有人取消一席，排第一的兩人組能否入班？用候補名冊試驗整組遞補、順位和空位的關係。',
      intro: '土日陶所採先到先排、整組入班。第一組要兩席，有人取消一席時，這一席會先留著。等第二席釋出，整組才轉正取。後面只報一位的人也要等。',
      heading: '從學員和老師兩邊核對同一堂課',
      steps: [
        ['挑一堂滿班課程', '進入個人試用，找尚未開課、沒有候補組別的滿班場次。先看老師名冊，確認有兩筆可以取消的單人報名。'],
        ['登記兩席候補', '用虛構暱稱報名，選兩人一起候補。回到「我的報名」，確認場次、狀態和人數。若只有一席需求，這個例子會有不同結果。'],
        ['取消第一筆單人報名', '從老師名冊取消一位尚未簽到的正取學員。名冊雖空出一席，兩人組仍在候補中。這時若接受新的單人報名，就會打亂原本的順序。'],
        ['再取消一筆單人報名', '回到相同場次取消第二位，接著到「我的報名」檢查兩人是否一起轉為正取，再核對老師名冊上的已報人數。']
      ],
      question: '如果排第一的兩人組自己退出呢？',
      answer: '系統會重新檢查後面的組別。假設剛好空出一席，下一組只要一席，前一組退出後就能遞補。規劃報名系統時，應先決定是否接受拆組、跳號，以及取消候補是否也要觸發重排。',
      action: '到土日陶所試候補'
    },
    en: {
      title: 'How does a class waitlist handle a group of two?',
      description: 'Try two cancellations in a full pottery class. See how queue order and group size determine when a waitlisted booking gets a place.',
      intro: 'Kiln keeps groups together and follows booking order. When the first group needs two places, one cancellation leaves a seat open. The group moves up only after a second seat becomes available. A solo applicant further down the list must wait.',
      heading: 'Compare the student and instructor views',
      steps: [
        ['Choose a full class', 'In the individual demo, look for an upcoming class with a full roster and no waitlist. Check that it has two separate single-seat bookings you can cancel.'],
        ['Join as a pair', 'Use a fictional nickname and join the waitlist for two. Check the class, status and party size in My bookings. A one-person booking would give a different result.'],
        ['Cancel one seat', 'In the instructor roster, cancel one confirmed solo booking before check-in. A seat opens but your pair stays on the waitlist. Letting a new solo applicant take this seat would bypass the queue.'],
        ['Cancel a second seat', 'Cancel the second solo booking for the same session. Check that both members of the pair are now confirmed in My bookings and verify the headcount in the roster.']
      ],
      question: 'What if the first group leaves the waitlist?',
      answer: 'Kiln checks the queue again. If one place is free and the next party is a solo applicant, that person can move up. When designing a booking system, decide whether to split groups, skip ahead or recheck the queue after a waitlist cancellation.',
      action: 'Try the waitlist in Kiln'
    }
  },
  {
    slug: 'housekeeping-handover', project: 'stay',
    zh: {
      title: '飯店退房後，房務與櫃檯怎麼交接？',
      description: '跟著汀舍房務系統走一次退房、清掃、退回重整、驗房和入住。用同一間房辨認哪個狀態才可以交給下一位房客。',
      intro: '汀舍把退房、清掃完成和可入住分成三個時間點。櫃檯退房後，房間進入待清潔。房務整理完交回驗收，檢查通過、沒有其他住客，而且訂單已到入住日期，櫃檯才能辦理入住。',
      heading: '用一間房測試交接有沒有漏掉步驟',
      steps: [
        ['櫃檯辦退房', '選一間有住客的房，記下房號，完成退房。確認上一筆住宿已結束，再到房務查看同一房號是否出現在待清潔清單。'],
        ['房務開始清掃', '領取同一間房的清掃工作。整理完成後送交驗收。此時若櫃檯已看到下一筆訂單，仍要等到房間驗收通過。'],
        ['試一次退回重整', '檢查床單、衛浴、備品和地板。選一項退回原因，回房務端核對同一房號與原因。重新開始清潔，完成後再送驗。'],
        ['櫃檯確認可入住', '驗收通過後，核對房號、預訂日期與入住狀態。如有當天有效的待入住訂單，可接著辦理入住，查看房況是否同步改變。']
      ],
      question: '解除維修鎖定後，櫃檯可以直接交房嗎？',
      answer: '汀舍把解除鎖定的房間送回驗收。即使工程已完工，櫃檯仍須確認房間可用。規劃交接表時，可以把房號、目前狀態、退回原因、最後處理時間與下一位負責人放在一起，減少口頭交班時漏掉的資訊。',
      action: '到汀舍試一次房務交接'
    },
    en: {
      title: 'How should the front desk and housekeeping hand over a room?',
      description: 'Follow one room through checkout, cleaning, a failed inspection and check-in. Test the handover in a hotel operations demo.',
      intro: 'Stay tracks checkout, cleaning completion and readiness separately. Checkout sends a room to housekeeping. Cleaning sends it to inspection. The front desk can check in the next guest only after approval, with a valid stay date and no current occupant.',
      heading: 'Test the handover with one room',
      steps: [
        ['Check out the departing guest', 'Pick an occupied room and note its number. Complete checkout, verify the previous stay has ended and find the room on the housekeeping list.'],
        ['Start cleaning', 'Start work on the same room and send it for inspection when finished. A new reservation may already be visible at the desk, but the room still needs approval.'],
        ['Send it back once', 'Check linens, bathroom, amenities and floors. Choose a reason to return the room. Confirm the room number and reason in housekeeping, start cleaning again and resubmit it.'],
        ['Approve the room', 'Confirm the room number, booking dates and status after approval. If a booking is due today, check the guest in and confirm the room status changes.']
      ],
      question: 'Can the front desk release a room immediately after repairs?',
      answer: 'Unlocking a room in Stay sends it to inspection. A completed repair still needs a room check. A useful shift handover includes the room number, status, reason for return, last action time and the person responsible for the next step.',
      action: 'Try a handover in Stay'
    }
  }
];
