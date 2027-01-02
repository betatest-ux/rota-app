# 18. Bringing in a rota, sharing it and comparing it

**Date:** 2 January 2027. **Status:** built. Replaces the library chosen in note 7. Accuracy on real rotas is still unknown.

## Reading pictures: not ML Kit after all

Note 7 chose Google's ML Kit. Its documentation says it sends Google usage figures and an id for each installation, and that an app cannot fully turn this off. That breaks the rule of no analytics and no network requests, so it was dropped.

- **iPhone:** Apple's Vision, which is part of the phone.
- **Android:** Tesseract, with its English reading data inside the app.

| Reader | Made-up rotas, boxes read exactly |
|---|---|
| Android | 1744 of 1788 |
| iPhone | 1775 of 1788 |

Each rota was tried clean, photographed at an angle, and in a dim room. These counts leave out 2 of the 21 pictures, where the lines were too faint for the table to be found. The user is told, and can try again. **These are easier than real rotas, so never quote them as the app's accuracy.**

Apple's reader often sees nothing in a picture of a single letter, such as E or N. Printing the word "Shift:" beside each box and reading 24 boxes at once fixed that, and was also the fastest of four ways tried. A test on GitHub's Mac fails if the count drops below 98%.

Both work with no connection. Our module `modules/read-rota` opens the picture or PDF page. The app finds the lines of the table, then reads one box at a time, so each shift has a person and a day.

## Never guess

- A box with writing that cannot be read, or only partly, is shown as unread. It is never taken as a day off.
- Times that could be morning or afternoon, such as 2.00-10.00, are always asked about unless they match a shift type.
- The user says what each code means the first time. The app remembers it for that workplace.
- Nothing is saved until the user has seen every change, and one tap undoes it all.
- Bringing in the same rota twice changes nothing. Shifts the user has added or edited stay as they are unless they choose otherwise: those changes start unticked and say why. The app remembers when each import was saved, so it can tell its own changes from the user's.
- Files are limited in size and number of pages, and a picture is removed from the app's folder after reading.
- From a My Kit backup, only the rota is read. Its pattern is only offered if every working day in it has a shift type, so a shift can never turn into a day off.

## Sharing

- Pictures, PDFs, messages, calendar files and spreadsheets of a rota never hold pay or notes. A test checks this.
- Pay is only in a report when the user picks **Hours and pay**, and the screen says so first.
- Pages are made by the phone's own printing, so nothing is uploaded.

## Comparing

- A code or file holds a name, the dates covered, and when that person is at work. It does not hold what the shifts are. The app says so.
- The code covers 13 weeks, so that it is easy to scan. The file covers a year.
- It is read by taking a picture of it. Scanning live video would need another library.
- A partner's shared calendar works too, without them having this app. Events with times count as work; all-day events do not.
- "Off" means a whole day with no work, or a stretch of two hours or more between 08:00 and 23:00. The list says when somebody has just finished a night.
