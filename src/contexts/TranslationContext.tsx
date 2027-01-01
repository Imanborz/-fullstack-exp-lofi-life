import { LANGUAGE_CODES } from '@/lib/languages';
import { translateBatch } from '@/lib/machineTranslate';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react';

// Any language from the catalog in @/lib/languages. Hand-written UI
// dictionaries exist for en/ru/nl/fr/de; for every other language the
// English strings are machine-translated at runtime (cached in
// localStorage) so the whole site follows the selected language.
export type Language = string;

interface TranslationContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: (key: string) => string;
}

const TranslationContext = createContext<TranslationContextType | undefined>(undefined);

const translations = {
  en: {
    'region.all': 'All regions', 'region.europe': 'Europe', 'region.asia': 'Asia',
    'region.africa': 'Africa', 'region.americas.oceania': 'Americas & Oceania',
    // Navigation & General
    'app.title': 'Islamic Lofi Rooms',
    'nav.rooms': 'Rooms',
    'nav.quran': 'Quran',
    'nav.help': 'Help',
    'language.selector': 'Language',

    // Main page content
    'main.subtitle': 'Choose your peaceful room for Qur\'an reading and reflection. Each room offers its own unique ambiance and sounds.',
    'main.message': 'Assalamu Aleykum Waramatullahi Wabarakatuh, dear brothers and sisters, I have not much knowledge on making sites nor do I have the necessary money to invest in my plans. So I would like your help if you like the concept that u see before you. I don\'t know how to make this work, but my intentions are to attract more muslims that can just relax and listen, study or read the Qur\'an in a lofi style for the more calm people. For people that like nature, knowledge and calmness of mind. So please feel free to aid me or use my site to its fullest, May Allah make it easy for all of you and may Allah reward you all nonetheless.',
    'main.verse': '"And it is He who sends down rain from heaven, and We produce thereby the vegetation of every kind."',
    'main.verse.reference': '- Qur\'an 6:99',
    'main.enter.room': 'Enter Room',

    // Room names and descriptions

    // Room interface
    'room.back': 'Back to Rooms',
    'info.view': 'View info', 'info.all.volume': 'All volume', 'info.favourite': 'Favourite', 'info.dark': 'Dark mode', 'info.back': 'Press Shift — main page', 'info.fullscreen': 'Press Escape — full view', 'info.adhaan': 'Adhaan', 'info.quran': "Qur'an",
    'room.fullscreen': 'Full screen',
    'room.exit.fullscreen': 'Exit full screen',
    'room.quran.click': 'Click the Qur\'an to begin reading',
    'room.audio.warning': '⚠️ Audio files not included - add your own to /public/sounds/',

    // Quran Reader
    'quran.title': 'Noble Qur\'an',
    'quran.select.surah': 'Select Surah',
    'quran.audio.player': 'Audio Player',
    'quran.settings': 'Recitation Settings',
    'quran.speed': 'Speed',
    'quran.repeat.word': 'Repeat each word',
    'quran.repeat.verse': 'Repeat each verse',
    'quran.repeat.surah': 'Repeat entire surah',
    'quran.display': 'Display Options',
    'quran.show.transliteration': 'Show Transliteration',
    'quran.show.translation': 'Show Translation',
    'quran.audio.warning': '⚠️ Audio files not included',
    'quran.word.click': '💡 Click any word to repeat it',
    'quran.audio.path': 'Add audio files to: /public/quran-audio/basit/[surah]/[verse].mp3',

    // Quran verses (Al-Fatihah)
    'quran.1.1.transliteration': 'Bismillahi r-rahmani r-raheem',
    'quran.1.1.translation': 'In the name of Allah, the Entirely Merciful, the Especially Merciful.',
    'quran.1.2.transliteration': 'Alhamdu lillahi rabbi l-\'alameen',
    'quran.1.2.translation': 'All praise is due to Allah, Lord of the worlds.',
    'quran.1.3.transliteration': 'Ar-rahmani r-raheem',
    'quran.1.3.translation': 'The Entirely Merciful, the Especially Merciful.',
    'quran.1.4.transliteration': 'Maliki yawmi d-deen',
    'quran.1.4.translation': 'Sovereign of the Day of Recompense.',
    'quran.1.5.transliteration': 'Iyyaka na\'budu wa iyyaka nasta\'een',
    'quran.1.5.translation': 'It is You we worship and You we ask for help.',
    'quran.1.6.transliteration': 'Ihdina s-sirata l-mustaqeem',
    'quran.1.6.translation': 'Guide us to the straight path.',
    'quran.1.7.transliteration': 'Sirata l-ladheena an\'amta \'alayhim ghayri l-maghdoobi \'alayhim wa la d-dalleen',
    'quran.1.7.translation': 'The path of those upon whom You have bestowed favor, not of those who have evoked [Your] anger or of those who are astray.',

    // Theme selector
    'theme.title': 'Choose Your Theme',
    'theme.subtitle': 'Select a theme that matches your mood and the atmosphere you desire',
    'theme.current': 'Current theme',
    'theme.default': 'Default',
    'theme.spring': 'Spring',
    'theme.summer': 'Summer',
    'theme.autumn': 'Autumn',
    'theme.winter': 'Winter',
    'theme.day': 'Day Cycle',
    'theme.night': 'Night Cycle',
    'theme.rainy': 'Rainy Days',

    // Help section
    'help.title': 'Help Me Out',
    'help.subtitle': 'Support this project and help me improve it',
    'help.with.money': 'With Money',
    'help.with.knowledge': 'With Knowledge',
    'help.donation.title': 'Support with Donation',
    'help.donation.subtitle': 'Choose an amount to support the development of this project',
    'help.contact.title': 'Contact Me',
    'help.contact.subtitle': 'Share your knowledge, ideas, or feedback',
    'help.open.paypal': 'Open PayPal',
    'help.paypal.instructions': 'Copy the email and send your donation via PayPal app or website',
    'help.phone': 'Phone',
    'help.contact.message': 'Feel free to reach out with suggestions, bug reports, or if you\'d like to contribute to the project!',

    // Clicker Game
    'clicker.title': 'Clicker Arcade',
    'clicker.instruction': 'Click the gift package to open it!',
    'clicker.dhikr.reminder': 'Never forget to do dhikr',
    'clicker.clicks.remaining': 'Clicks remaining',
    'clicker.clicked.times': 'You\'ve clicked {count} times!',
    'clicker.gift.opened': 'Gift Opened!',
    'clicker.open.another': 'Open Another Gift',

    // Recitation Controls
    'recitation.start': 'Start Qur\'an Recitation',
    'recitation.start.fatihah': 'Start Al-Fatihah',
    'recitation.surah.verse': 'Surah {surah}, Verse {verse}',
    'recitation.audio.warning': '⚠️ Audio files not included - add to /public/quran-audio/',

    // Navigation
    'navigation.back': 'Back',

    // QuranReader Interface
    'quran.select.surah.placeholder': 'Select Surah',
    'quran.show.transliteration.label': 'Show transliteration',
    'quran.show.translation.label': 'Show translation',
    'quran.transliteration.info': 'Scientific transliteration with diacritics: ḥ, ṣ, ḍ, ṭ, ẓ, ʿ (ayn), ʾ (hamza)',
    'quran.loading': 'Loading…',
    'quran.error': 'Error',
    'quran.no.verses': 'No verses loaded.',
    'quran.close': 'Close',
    'quran.transliteration.section': 'Transliteration',
    'quran.translation.section': 'Translation',
    'quran.gloss.section': 'Word by word',

    // Interactive Components
    'component.quran.tooltip': 'Click to Read Quran',
    'component.calendar.tooltip': 'Islamic Calendar',
    'component.prayers.tooltip': 'Click for Prayer Times',
    'component.bukhari.tooltip': 'Sahih Al-Bukhari',
    'component.muslim.tooltip': 'Sahih Muslim',
    'component.sound.tooltip': 'Sound Controls',
    'widget.resize': 'Drag corner to resize',
    'widget.rotate': 'Drag to rotate, double-click to reset', 'widget.settings': 'Icon settings', 'widget.example': 'Example', 'widget.copyAll': 'Copy style to all rooms', 'widget.addPreset': 'Add to preset', 'widget.presets': 'Presets', 'widget.preset': 'Preset', 'widget.addToRoom': 'Add to this room', 'widget.copiedAll': 'Copied to all rooms', 'widget.presetAdded': 'Preset saved', 'widget.presetApplied': 'Preset added to this room', 'widget.deletePreset': 'Delete preset', 'widget.addNewPreset': 'Add new preset', 'widget.presetDeleted': 'Preset deleted', 'dhikr.colour.feather': 'Feathers / strings / tassel colour', 'widget.section.patterns': 'Patterns', 'widget.section.colors': 'Colours', 'widget.section.styles': 'Styles / shapes', 'widget.perspective': 'Perspective', 'widget.perspective.depth': 'Depth', 'widget.perspective.hint': 'Drag the handle at the bottom-left of the icon: the first movement decides — sideways moves only the viewpoint, up/down changes only the depth.', 'widget.perspective.drag': 'Drag for perspective: sideways for viewpoint, up/down for depth', 'widget.pattern.none': 'No pattern', 'widget.pattern.dots': 'Dots', 'widget.pattern.grid': 'Grid', 'widget.pattern.diagonal': 'Diagonal stripes', 'widget.pattern.diamonds': 'Diamonds', 'widget.pattern.waves': 'Waves', 'widget.pattern.rings': 'Rings', 'widget.pattern.sparkle': 'Sparkle', 'dhikr.pattern.plain': 'Plain', 'dhikr.pattern.wood': 'Wood grain', 'dhikr.pattern.marble': 'Marble', 'dhikr.pattern.dots': 'Dots', 'dhikr.pattern.stripes': 'Stripes', 'dhikr.pattern.sparkle': 'Sparkle', 'dhikr.pose': 'Bead pose', 'dhikr.pose.draped': 'Draped loop', 'dhikr.pose.hanging': 'Hanging loop', 'dhikr.pose.lying': 'Lying flat', 'dhikr.pose.hint': 'Drag every ball, the imam bead, the cap and the extras themselves (tassel, strings, feathers, end balls) to pose the beads; extras hang and bend like real hair under gravity — pull them anywhere, lower them onto the floor and they bend and spread.', 'dhikr.pose.ball': 'Drag this bead', 'dhikr.pose.tail': 'Drag this tail part', 'dhikr.material': 'Bead style', 'dhikr.material.shiny': 'Shiny', 'dhikr.material.woody': 'Woody', 'dhikr.material.marble': 'Marble', 'dhikr.material.stone': 'Stone', 'dhikr.material.combo': 'Small + big turquoise barrel', 'dhikr.extras': 'Tail extras', 'dhikr.extras.feather': 'Feathers + balls', 'dhikr.extras.strings': 'Strings', 'dhikr.extras.balls': 'Balls only', 'dhikr.extras.feather-no-balls': 'Feathers, no balls', 'dhikr.extras.tassel': 'Long tassel strings', 'dhikr.extras.none': 'None', 'dhikr.colour.balls': 'Balls colour', 'dhikr.colour.extras': 'Extras colour', 'dhikr.holder': 'Feather holder', 'dhikr.holder.gold': 'Gold', 'dhikr.holder.silver': 'Silver', 'dhikr.digital.style': 'Digital counter style', 'dhikr.digital.diamond': 'Diamonds & pearls', 'dhikr.digital.colour-buttons': 'Colour buttons, black inside', 'dhikr.digital.same-colour': 'One colour, strap', 'dhikr.digital.phone': 'Phone counter', 'dhikr.digital.ring': 'Ring with counter', 'dhikr.digital.ring-plain': 'Plain ring, no counter', 'dhikr.digital.handheld': 'Handheld with tassel', 'dhikr.colour.body': 'Body colour', 'dhikr.colour.buttons': 'Buttons / extras colour', 'dhikr.colour.phone': 'Phone colour', 'dhikr.colour.interface': 'Interface colour', 'dhikr.colour.ring': 'Ring colour', 'dhikr.colour.tassel': 'Tassel colour', 'book.form.name.original': 'Original', 'book.form.name.flat': 'Flat', 'book.form.name.standing': 'Standing',
    'mat.design.ornate': 'Ornate prayer mat', 'mat.design.quilted': 'Quilted prayer mat', 'mat.design.rolled': 'Rolled prayer mat', 'mat.perspective': 'Ground perspective', 'mat.perspective.depth': 'Depth', 'mat.perspective.hint': 'Drag the handle at the bottom-left of the mat: the first movement decides — sideways moves only the viewpoint, up/down changes only the depth.', 'mat.perspective.drag': 'Drag for perspective: sideways for viewpoint, up/down for depth', 'mat.pov.above': 'From above', 'mat.pov.behind': 'From behind', 'mat.pov.left': 'From the left side', 'mat.pov.right': 'From the right side', 'mat.colour': 'Prayer mat colour', 'mat.colour.mat': 'Mat colour', 'mat.colour.pattern': 'Pattern colour', 'mat.pattern': 'Prayer mat pattern', 'mat.pattern.flowers': 'Flowers', 'mat.pattern.squiggle-a': 'Squiggles', 'mat.pattern.big-dots': 'Big dots', 'mat.pattern.waves-a': 'Waves', 'mat.pattern.polka': 'Polka dots', 'mat.pattern.grid-a': 'Grid', 'mat.pattern.diagonal-a': 'Diagonal stripes', 'mat.pattern.donuts': 'Rings', 'mat.pattern.contour-a': 'Contour lines', 'mat.pattern.chevron-a': 'Chevron', 'mat.pattern.wavy-bands': 'Wavy bands', 'mat.pattern.diamond-sparkle': 'Diamonds', 'mat.pattern.striped-checker': 'Striped checker', 'mat.pattern.contour-b': 'Flowing lines', 'mat.pattern.dot-gradient': 'Dot gradient', 'mat.pattern.plus-grid': 'Plus signs', 'mat.pattern.circles-star': 'Circles', 'mat.pattern.diamond-rows': 'Diamond rows', 'mat.pattern.chevron-b': 'Thin chevron', 'mat.pattern.fine-grid': 'Fine grid', 'mat.pattern.waves-b': 'Thin waves', 'mat.pattern.sunburst': 'Sunburst', 'mat.pattern.diagonal-b': 'Thin diagonal stripes', 'mat.pattern.squiggle-b': 'Curved squiggles', 'mat.pattern.checkerboard': 'Checkerboard', 'mat.pattern.square-dots': 'Squares', 'mat.pattern.lattice': 'Lattice', 'mat.pattern.large-grid': 'Large grid', 'mat.pattern.contour-c': 'Wavy lines', 'mat.pattern.cross-lattice': 'Cross lattice', 'mat.pattern.none': 'No pattern', 'mat.pattern.rect.classic': 'Classic mihrab', 'mat.pattern.rect.circles': 'Circle border', 'mat.pattern.rect.vine': 'Vine border', 'mat.pattern.rect.triangles': 'Triangle border', 'mat.pattern.rect.floral': 'Floral border', 'mat.pattern.rect.diamonds': 'Diamond border', 'mat.pattern.rect.dots': 'Dot border', 'mat.pattern.rect.stars': 'Star border', 'mat.pattern.rect.stripes': 'Striped border', 'mat.pattern.rect.checker': 'Checker border', 'mat.pattern.rect.lattice': 'Lattice border', 'mat.pattern.rect.plain': 'Plain', 'mat.pattern.arch.classic': 'Quilted', 'mat.pattern.arch.triangles': 'Triangle lattice', 'mat.pattern.arch.floral': 'Floral arch', 'mat.pattern.arch.stars': 'Stars', 'mat.pattern.arch.crescent': 'Crescent', 'mat.pattern.arch.diamonds': 'Diamonds', 'mat.pattern.arch.medallion': 'Medallion', 'mat.pattern.arch.vine': 'Vine arch', 'mat.pattern.arch.dots': 'Dots', 'mat.pattern.arch.mosque': 'Mosque', 'mat.pattern.arch.geometric': 'Geometric', 'mat.pattern.arch.plain': 'Plain',
    'dhikr.tooltip': 'Dhikr Counter', 'sound.design.headphones': 'Over-ear headphones', 'sound.design.earbuds': 'Wireless earbuds', 'sound.design.sport': 'Sport earbuds', 'sound.design.speaker': 'Bluetooth speaker', 'sound.design.studio': 'Studio monitor', 'sound.design.party': 'Party speaker', 'sound.design.wired': 'Wired earphones', 'sound.colour': 'Sound icon colour', 'dhikr.title': 'Dhikr Counter', 'dhikr.design.beads': 'Prayer beads', 'dhikr.design.digital': 'Digital counter', 'dhikr.colour': 'Dhikr counter colour', 'dhikr.count': 'Count', 'dhikr.reset': 'Reset', 'dhikr.record': 'Record', 'dhikr.examples': 'Examples', 'dhikr.examples.title': 'Dhikr Reminder', 'dhikr.close': 'Close', 'controls.dhikr': 'Dhikr Counter', 'dhikr.example.1': 'Glory be to Allah.', 'dhikr.example.2': 'Praise be to Allah.', 'dhikr.example.3': 'There is no god except Allah.', 'dhikr.example.4': 'Allah is most Great.', 'dhikr.example.5': 'I seek forgiveness from Allah.', 'dhikr.example.6': 'There is no power and no strength except with Allah.', 'dhikr.example.7': 'Glory and praise is to Allah.', 'dhikr.example.8': 'Glory be to Allah, the Greatest.', 'dhikr.examples.verse': '"Verily, in the remembrance of Allah do hearts find rest" [ar-Ra\'d 13:28]',
    'controls.nasai': 'Sunan an-Nasa\'i', 'controls.abudawud': 'Sunan Abi Dawud', 'controls.tirmidhi': 'Jami at-Tirmidhi', 'controls.ibnmajah': 'Sunan Ibn Majah', 'controls.malik': 'Muwatta Malik', 'controls.ahmed': 'Musnad Ahmad', 'controls.darimi': 'Sunan ad-Darimi', 'hadith.topics.count': 'hadith', 'hadith.search.number': 'Go to hadith number', 'hadith.go': 'Go', 'hadith.go.back': 'Go back', 'quran.topics.count': 'surahs', 'quran.search.placeholder': 'Search surah number or name (e.g. 2, Al-Baqarah, 2:255)', 'quran.favourites': 'Favourites', 'quran.favourites.empty': 'No favourites yet. Star a surah or a verse while reading to find it here.', 'quran.favourite.toggle': 'Favourite this verse', 'quran.verses.count': 'verses', 'hadith.to': 'to', 'hadith.favourites': 'Favourites', 'hadith.favourites.empty': 'No favourites in this book yet. Star a chapter or a hadith while reading to find it here.', 'hadith.favourite.toggle': 'Favourite this hadith', 'hadith.partial.note': 'partial edition (chapters 8–30 not yet available)', 'hadith.arabic.only.note': 'Arabic only — no official translation of this book is available yet.', 'hadith.books.menu': 'Books', 'hadith.unavailable.short': 'text not available yet', 'hadith.partial.short': 'partial', 'hadith.arabic.only.short': 'Arabic only', 'hadith.unavailable.note': 'This collection is not available in a free verified dataset yet, so its text is not shown here rather than risk errors. It will be added when a reliable source is available.', 'hadith.filter.sahih.only': 'Sahih only', 'hadith.filter.include.hasan': 'Include Hasan', 'hadith.filter.no.grading.data': 'No grading data for this book, so the filter cannot match hadith here.', 'hadith.filter.none': 'No hadith in this chapter matches the grading filter.', 'hadith.search.word.placeholder': 'Search a word or hadith number (e.g. Miswak)', 'quran.search.word.placeholder': 'Search a word, surah or verse (e.g. mercy, 2:255)', 'book.search.searching': 'Searching the whole book…', 'book.search.results': 'results', 'book.search.showing.first': 'showing first', 'book.search.none': 'No matches for',
    'book.form.flat': 'Lay book flat', 'book.form.standing': 'Stand book up', 'book.form.original': 'Original book', 'book.colour': 'Book colour', 'book.colour.custom': 'Choose any colour',
    'book.night.mode': 'Night mode', 'book.night.mode.on': 'Turn on book night mode', 'book.night.mode.off': 'Turn off book night mode',
    'book.text.size': 'Text size',
    'quran.text.size.decrease': 'Decrease text size', 'quran.text.size.increase': 'Increase text size', 'quran.text.size.reset': 'Reset text size',
    'book.ui.size': 'UI size', 'book.ui.size.decrease': 'Decrease UI size', 'book.ui.size.increase': 'Increase UI size', 'book.ui.size.reset': 'Reset UI size',
    'book.ui.size.compact': 'Compact', 'book.ui.size.normal': 'Normal', 'book.ui.size.large': 'Large',
    'book.window.expand': 'Make book fill the room', 'book.window.restore': 'Restore book window size',
    'book.options.hide': 'Hide size and translation options', 'book.options.show': 'Show size and translation options',
    'quran.verse.number': 'Verse number', 'quran.verse.go.to': 'Go to verse',
    'quran.favourite.surah.toggle': 'Favourite this surah', 'quran.loop.surah.on': 'Loop this surah', 'quran.loop.surah.off': 'Stop looping this surah', 'quran.loop.verse.on': 'Loop this verse', 'quran.loop.verse.off': 'Stop looping this verse',
    'hadith.favourite.chapter.toggle': 'Favourite this chapter',
    'calendar.shape.front': 'Calendar front view', 'calendar.shape.left-wall': 'Calendar on left wall', 'calendar.shape.right-wall': 'Calendar on right wall', 'calendar.colour': 'Calendar colour', 'calendar.colour.custom': 'Choose any colour',
    'clock.round': 'Round clock', 'clock.format.square-text': 'Square clock with text', 'clock.format.round-analog': 'Round analog clock', 'clock.format.round-digital': 'Round digital clock', 'clock.format.square-digital': 'Square digital clock', 'clock.format.round': 'Round clock', 'clock.format.digital': 'Digital alarm clock', 'clock.format.pocket': 'Pocket watch', 'clock.format.wrist': 'Wrist watch', 'clock.format.alarm': 'Alarm clock', 'clock.format.grandfather': 'Grandfather clock', 'clock.format.cuckoo': 'Cuckoo clock', 'clock.format.hourglass': 'Prayer hourglass', 'clock.colour.rim': 'Rim colour (around the face)', 'clock.colour.original': 'Original rim colour', 'clock.face.dark': 'Dark clock face', 'clock.colour.body': 'Structure colour (case / strap / casing)', 'clock.colour.accent': 'Ticking parts colour (pendulum / weights / chain)', 'clock.colour.digits': 'Numbers colour', 'clock.colour.originalExtra': 'Original colour', 'clock.material': 'Material (structure only)', 'clock.material.none': 'No material', 'clock.material.leather': 'Leather', 'clock.material.wood': 'Wood', 'clock.material.stone': 'Stone', 'clock.material.bricks': 'Bricks', 'clock.material.solid': 'Solid', 'clock.material.shiny': 'Shiny', 'clock.material.glass': 'Glass', 'clock.square': 'Square clock', 'clock.colour': 'Clock colour',
    'clock.options': 'Clock options', 'clock.alarm': 'Alarm', 'clock.movement': 'Movement', 'clock.alarm.on': 'Turn on alarm', 'clock.alarm.off': 'Turn off alarm', 'clock.movement.on': 'Turn on movement', 'clock.movement.off': 'Turn off movement', 'clock.adhan.choose': 'Adhan (call to prayer)', 'clock.adhan.stop': 'Stop adhan', 'clock.stop': 'Stop', 'clock.test': 'Test', 'clock.test.stop': 'Stop test', 'clock.test.hint': 'See how the clock moves at prayer time', 'clock.adhan.madinah': 'Madinah (Prophet’s Mosque)', 'clock.adhan.beautiful': 'Beautiful adhan', 'dhikr.art.tally': 'Tally counter', 'dhikr.art.count': 'Count', 'dhikr.art.reset': 'Reset', 'dhikr.art.led': 'LED',
    'clock.colour.black': 'Black', 'clock.colour.transparent': 'Transparent', 'clock.colour.white': 'White', 'clock.colour.gold': 'Gold',

    // Room filters
    'filter.all': 'All',
    'filter.favourites': 'Favourites', 'filter.cantchoose': "Can't choose",
    'filter.favourites.empty': 'No favourite rooms yet — tap the star on a room to add it here.',
    'filter.places': 'Places',
    'filter.hobbies': 'Hobbies',
    'filter.sports': 'Sports',

    'filter.chilling': 'Chilling',
    'filter.mechanics': 'Mechanics', 'filter.transport': 'Transport',
    'filter.outside': 'Outside',
    'filter.cities': 'Cities',
    'filter.worlds': 'Worlds', 'filter.fantasy': 'Fantasy', 'filter.games': 'Games', 'room.game-room.name': 'Game Room', "common.close": "Close", "game.play": "Play", "game.title": "Gaming Room", "game.store": "store", "game.records": "records", "game.gallery": "gallery", "game.gallery.locked": "Locked video", "game.pts": "pts", "game.window": "Game", "game.shop.free": "Free", "game.shop.page": "Page", "game.shop.prev": "Previous page", "game.shop.next": "Next page", "game.shop.books-styles": "Buy all books", "game.shop.clocks-styles": "Buy all clocks", "game.shop.mats-styles": "Buy all prayer mats", "game.shop.headphones-styles": "Buy all headphones", "game.shop.dhikr-styles": "Buy all dhikr items", "game.shop.calendars-styles": "Buy all calendars", "game.shop.books-patterns": "Buy all book patterns and colors", "game.shop.headphones-patterns": "Buy all headphones patterns and colors", "game.shop.dhikr-patterns": "Buy all dhikr items patterns and colors", "game.shop.mats-patterns": "Buy all prayer mat patterns and colors", "game.shop.clocks-patterns": "Buy all clock patterns and colors", "game.shop.calendars-patterns": "Buy all calendar patterns and colors", "game.records.choose": "Choose the country you are representing", "game.records.players": "players", "game.records.change": "Change country", "game.records.country.ingushetia": "Ingushetia", "game.records.country.chechnya": "Chechnya", "game.records.country.dagestan": "Dagestan", "game.locked": "Locked — buy it in the Gaming Room store", "game.sirat.name": "Sirat", "game.sirat.how": "Tap with finger or spacebar to jump, avoid pins and cross the bridge safely.", "game.sirat.start": "Tap, click or press Space to start", "game.sirat.pause": "Pause", "game.sirat.resume": "Resume", "game.sirat.restart": "Restart", "game.sirat.paused": "Paused", "game.sirat.checkpoint": "Checkpoint", "game.sirat.best": "Best", "game.sirat.dead": "The ball hit a pin!", "game.sirat.dhikr.total": "Total dhikr points", "game.sirat.dhikr.need": "You need", "game.sirat.use.checkpoint": "Use for checkpoint", "game.sirat.main.page": "Go to main page", "game.sirat.keys": "Space / tap: jump · Ctrl: pause · R: restart from 0", "game.sirat.video": "Checkpoint 100 video", "game.mode.easy": "easy mode", "game.mode.hard": "hard mode", "game.test.mode": "Test mode — nothing counts yet", "game.sirat.highscore": "Highscore", "game.sirat.hard.how": "Hard mode: double speed. Tap again in the air to double jump, even over pins in the air.", "game.scales.name": "Scales", "game.scales.how": "Move the basket with your mouse/fingers. Catch the permissible things and avoid the haram", "game.scales.hard.how": "Hard mode: starts at the speed of easy checkpoint 50, points still start at 0, and it only gets faster.", "game.scales.play": "Play", "game.scales.bad": "Bad", "game.scales.dead": "You caught 10 bad objects!", "game.scales.win": "Checkpoint 100 reached!", "game.scales.continue": "Continue", "game.scales.video": "Checkpoint 100 video", "game.scales.keys": "Mouse / finger: move basket · Ctrl: pause · R: restart from 0", "game.grave.name": "Grave", "game.grave.how": "Answer every question correctly. One mistake or running out of time ends the run.", "game.grave.ok": "OK", "game.grave.time": "Time left", "game.grave.dead.wrong": "Wrong answer!", "game.grave.dead.time": "Time is up!", "game.grave.win": "Checkpoint 100 reached!", "game.grave.video": "Checkpoint 100 video", "game.grave.end": "End game", "game.grave.keys": "Ctrl: pause · R: restart", "game.heart.name": "Character", "game.heart.how": "Move with Q/A and D, aim with the mouse and click to shoot the black spots. Do not let them touch your heart.", "game.heart.dead": "A black spot touched your heart!", "game.heart.win": "Checkpoint 100 reached!", "game.heart.wave": "Wave", "game.heart.keys": "Q/A: left · D: right · Mouse: aim, click: shoot · Ctrl: pause · R: restart from 0", "game.heart.video": "Checkpoint 100 video", "game.knowledge.name": "Distraction", "game.knowledge.how": "Move the book with W/Z, A/Q, S and D. Collect all the coins, eat an Arabic letter to gain power for 5 seconds, then eat the phone, controller, headphones and mouse. Do not let them catch you.", "game.knowledge.dead": "An object caught the book!", "game.knowledge.win": "Level complete!", "game.knowledge.keys": "W/Z: up · A/Q: left · S: down · D: right · Ctrl: pause · R: restart from 0", "game.knowledge.video": "Checkpoint 100 video", "game.grave.q1": "How many times a day do you have to pray obligatory prayers (fard)?", "game.grave.q1.a1": "2 times", "game.grave.q1.a2": "5 times", "game.grave.q1.a3": "11 times", "game.grave.q1.a4": "8 times", "game.grave.q1.why": "The five daily fard prayers are Fajr, Dhuhr, Asr, Maghrib and Isha.", "game.grave.q2": "When do you pray the Witr prayer?", "game.grave.q2.a1": "Anytime after Isha to Fajr", "game.grave.q2.a2": "Anytime of the day", "game.grave.q2.a3": "After Fajr only", "game.grave.q2.a4": "During the white days", "game.grave.q2.why": "Witr is prayed at night, after Isha and before Fajr.", "game.grave.q3": "What do we say before eating or drinking?", "game.grave.q3.a1": "Alhamdulillah", "game.grave.q3.a2": "Subhan'Allah", "game.grave.q3.a3": "Bismillah", "game.grave.q3.a4": "Astaghfirullah", "game.grave.q3.why": "We begin with Bismillah, in the name of Allah, before eating or drinking.", "game.grave.q4": "What do we read to protect ourselves from the jinn?", "game.grave.q4.a1": "Al-Kahf", "game.grave.q4.a2": "Al-Fatiha", "game.grave.q4.a3": "Ayat-ul Kursi", "game.grave.q4.a4": "The last 3 surahs of the Qur'an", "game.grave.q4.why": "Ayat-ul Kursi is read for protection; whoever reads it at night has a guardian from Allah until morning.", "game.grave.q5": "What do we read for protection against the trials of the Dajjal?", "game.grave.q5.a1": "Al-Kahf", "game.grave.q5.a2": "Al-Baqarah", "game.grave.q5.a3": "Yasin", "game.grave.q5.a4": "The last 3 surahs of the Qur'an", "game.grave.q5.why": "Reading and memorising the first and/or last 10 verses of Surah Al-Kahf protects against the trials of the Dajjal.", "game.grave.q6": "What does sincere Istighfar do?", "game.grave.q6.a1": "It removes your sins", "game.grave.q6.a2": "It protects you from harm", "game.grave.q6.a3": "It gives you good deeds and blessings", "game.grave.q6.a4": "All of them", "game.grave.q6.why": "Sincere istighfar brings forgiveness, protection, good deeds and blessings.", "game.grave.q7": "How often does a Muslim have to do Hajj in his life?", "game.grave.q7.a1": "At least 5 times", "game.grave.q7.a2": "Every year", "game.grave.q7.a3": "More than 2", "game.grave.q7.a4": "At least once (if you are able to)", "game.grave.q7.why": "Hajj is obligatory once in a lifetime for whoever is able to make the journey.", "game.grave.q8": "What sins/actions bring you out of Islam?", "game.grave.q8.a1": "Shirk", "game.grave.q8.a2": "Suicide", "game.grave.q8.a3": "Abandonment of prayer", "game.grave.q8.a4": "All of them", "game.grave.q8.why": "Shirk, suicide and abandoning the prayer are all among the gravest matters that take a person out of Islam.", "game.grave.q9": "What sins are absolutely unforgivable even after sincere Istighfar?", "game.grave.q9.a1": "Riba", "game.grave.q9.a2": "Zina", "game.grave.q9.a3": "Murder", "game.grave.q9.a4": "None of them", "game.grave.q9.why": "None of them: with sincere istighfar and tawbah, Allah forgives sins, so never despair of His mercy.", "game.grave.q10": "What Lord do you serve?", "game.grave.q10.a1": "Allah", "game.grave.q10.why": "Allah alone is our Lord, and He alone is worthy of worship.",
    'filter.fantasy.empty': 'Fantasy rooms coming soon — inspired by movies, cartoons, shows and anime.',
    'filter.search.rooms': 'Search rooms...',
    'sound.quran': "Qur'an recitation",
    'sound.rain': 'Rain', 'sound.thunder': 'Thunder', 'sound.wind': 'Wind', 'sound.wind-rain': 'Wind & rain',
    'sound.fireplace': 'Fireplace', 'sound.birds': 'Birds outside',
    'sound.crickets': 'Crickets', 'sound.waves': 'Waves',
    'sound.crowd': 'Crowd murmur', 'sound.ball': 'Ball sounds',
    'sound.train': 'Train', 'sound.city': 'City murmur',
    'sound.pages': 'Page turns',
    'sound.kitchen': 'Kitchen sounds', 'sound.forest': 'Forest', 'sound.pool': 'Pool water',
    'sound.cooking': 'Cooking', 'sound.dishes': 'Dishes', 'sound.match': 'Match',
    'sound.people': 'People mumbling', 'sound.mumbling': 'Family Voices', 'sound.traffic': 'Traffic',
    'sound.basketball': 'Basketball game', 'sound.tennis': 'Tennis match',
    'sound.badminton': 'Badminton hall', 'sound.lake': 'Lake water',
    'sound.american-football': 'American football', 'sound.archery': 'Archery', 'sound.bowling': 'Bowling', 'sound.boxing': 'Boxing', 'sound.chess': 'Chess pieces', 'sound.cycling': 'Cycling', 'sound.fishing': 'Fishing reel', 'sound.golf': 'Golf hits', 'sound.weights': 'Weights', 'sound.ice-hockey': 'Ice hockey', 'sound.skateboard': 'Skateboard', 'sound.skiing': 'Skiing', 'sound.surf': 'Surf waves', 'sound.swimming': 'Swimming pool', 'sound.table-tennis': 'Table tennis', 'sound.volleyball': 'Volleyball',
    'sound.bus-cozy': 'Cozy bus', 'sound.bus-noisy': 'Noisy bus',
    'sound.plane-cabin': 'Plane cabin', 'sound.plane-flying': 'Flying plane', 'sound.plane-quiet': 'Quiet plane',
    'sound.tram-cozy': 'Cozy tram', 'sound.tram-full': 'Full tram', 'sound.tram-silent': 'Silent tram',
    'sound.train-empty': 'Empty train', 'sound.train-cozy': 'Cozy train',
    'sound.boat-cozy': 'Cozy boat', 'sound.boat-sailing': 'Sailing boat', 'sound.boat-pirate': 'Pirate ship', 'sound.boat-cruise': 'Cruise lounge', 'sound.car-driving': 'Driving car', 'sound.car-redlight': 'Red Light', 'sound.car-riding': 'Car Ride',
    'alive.title': 'Animals',
    'alive.bees': 'Bees', 'alive.big-cat': 'Big cat', 'alive.birds': 'Birds', 'alive.cats': 'Cats',
    'alive.chickens': 'Chickens', 'alive.cockatiels': 'Cockatiels', 'alive.cows': 'Cows',
    'alive.crickets': 'Crickets', 'alive.crows': 'Crows', 'alive.dogs': 'Dogs', 'alive.dolphins': 'Dolphins',
    'alive.fish': 'Fish', 'alive.goats': 'Goats', 'alive.hen': 'Hen', 'alive.horses': 'Horses',
    'alive.humans': 'Humans', 'alive.hyenas': 'Hyenas', 'alive.monkey': 'Monkey', 'alive.mosquitoes': 'Mosquitoes', 'alive.owl': 'Owl', 'alive.budgies': 'Budgies',
    'alive.sheep': 'Sheep', 'alive.snakes': 'Snakes', 'alive.toad': 'Toad',
    'alive.whales': 'Whales', 'alive.wolves': 'Wolves',
    'room.driving-car.name': 'Driving Car', 'room.riding-car.name': 'Riding Car',
    'room.noisy-train.name': 'Noisy Train', 'room.empty-train.name': 'Empty Train', 'room.cozy-train.name': 'Cozy Train',
    'room.cozy-bus.name': 'Cozy Bus', 'room.noisy-bus.name': 'Noisy Bus',
    'room.cozy-tram.name': 'Cozy Tram', 'room.full-tram.name': 'Full Tram', 'room.silent-tram.name': 'Silent Tram',
    'room.cozy-boat.name': 'Cozy Boat', 'room.sailing-boat.name': 'Sailing Boat',
    'room.pirate-ship.name': 'Pirate Ship', 'room.cruise-lounge.name': 'Cruise Lounge',
    'room.plane-cabin.name': 'Plane Cabin', 'room.flying-plane.name': 'Flying Plane', 'room.quiet-plane.name': 'Quiet Plane',
    'room.autumn-leaves-room.name': "Autumn Leaves Room",
    'room.bedroom.name': "Bedroom",
    'room.foggy-morning-kitchen.name': "Foggy Morning Kitchen",
    'room.kitchen.name': "Kitchen",
    'room.library.name': "Library",
    'room.living-room.name': "Living Room",
    'room.night-train-cabin.name': "Night Train Cabin",
    'room.prayer-corner.name': "Prayer Corner",
    'room.rainy-attic.name': "Rainy Attic",
    'room.ramadan-nights.name': "Ramadan Nights",
    'room.snowy-cabin-window.name': "Snowy Cabin Window",
    'room.spring-garden-room.name': "Spring Garden Room",
    'room.study-desk.name': "Study Desk",
    'room.thunderstorm-room.name': "Thunderstorm Room",
    'room.treehouse.name': "Treehouse",
    'room.winter-fireplace.name': "Winter Fireplace",
    'room.american-football.name': "American Football",
    'room.archery-range.name': "Archery Range",
    'room.badminton.name': "Badminton",
    'room.basketball.name': "Basketball",
    'room.bowling-room.name': "Bowling Room",
    'room.boxing-gym.name': "Boxing Gym",
    'room.chess-room.name': "Chess Room",
    'room.cycling.name': "Cycling",
    'room.fishing-dock-cabin.name': "Fishing Dock Cabin",
    'room.golf.name': "Golf",
    'room.gym-weights-room.name': "Gym Weights Room",
    'room.ice-hockey.name': "Ice Hockey",
    'room.martial-arts-dojo.name': "Martial Arts Dojo",
    'room.skateboard-room.name': "Skateboard Room",
    'room.ski-lodge.name': "Ski Lodge",
    'room.soccer.name': "Soccer",
    'room.surf.name': "Surf",
    'room.swimming-pool-room.name': "Swimming Pool Room",
    'room.table-tennis.name': "Table Tennis",
    'room.tennis.name': "Tennis",
    'room.volleyball.name': "Volleyball",
    'room.airplane-hangar.name': "Airplane Hangar",
    'room.boat-deck.name': "Boat Deck",
    'room.car-garage.name': "Car Garage",
    'room.motorcycle-workshop.name': "Motorcycle Workshop",
    'room.train-cabin.name': "Train Cabin",
    'room.beach-hut.name': "Beach Hut",
    'room.campfire-night.name': "Campfire Night",
    'room.city-balcony.name': "City Balcony",
    'room.desert-camp.name': "Desert Camp",
    'room.forest-cabin.name': "Forest Cabin",
    'room.mountain-lodge.name': "Mountain Lodge",
    'room.abu-dhabi.name': "Abu Dhabi",
    'room.amman.name': "Amman",
    'room.amsterdam.name': "Amsterdam",
    'room.andorra-la-vella.name': "Andorra La Vella",
    'room.ankara.name': "Ankara",
    'room.ashgabat.name': "Ashgabat",
    'room.astana.name': "Astana",
    'room.athens.name': "Athens",
    'room.baghdad.name': "Baghdad",
    'room.baku.name': "Baku",
    'room.bandar-seri-begawan.name': "Bandar Seri Begawan",
    'room.bangkok.name': "Bangkok",
    'room.beijing.name': "Beijing",
    'room.beirut.name': "Beirut",
    'room.belgrade.name': "Belgrade",
    'room.berlin.name': "Berlin",
    'room.bern.name': "Bern",
    'room.bishkek.name': "Bishkek",
    'room.bratislava.name': "Bratislava",
    'room.brussels.name': "Brussels",
    'room.bucharest.name': "Bucharest",
    'room.budapest.name': "Budapest",
    'room.cairo.name': "Cairo",
    'room.canberra.name': "Canberra",
    'room.chechnya.name': "Chechnya",
    'room.chisinau.name': "Chisinau",
    'room.colombo.name': "Colombo",
    'room.copenhagen.name': "Copenhagen",
    'room.dagestan.name': "Dagestan",
    'room.damascus.name': "Damascus",
    'room.dhaka.name': "Dhaka",
    'room.doha.name': "Doha",
    'room.dubai-wind.name': "Dubai",
    'room.dublin.name': "Dublin",
    'room.dushanbe.name': "Dushanbe",
    'room.egypt.name': "Egypt",
    'room.georgia.name': "Georgia",
    'room.hanoi.name': "Hanoi",
    'room.helsinki.name': "Helsinki",
    'room.hong-kong.name': "Hong Kong",
    'room.honolulu.name': "Honolulu",
    'room.ingushetia.name': "Ingushetia",
    'room.islamabad.name': "Islamabad",
    'room.istanbul.name': "Istanbul",
    'room.jakarta.name': "Jakarta",
    'room.kabul.name': "Kabul",
    'room.kathmandu.name': "Kathmandu",
    'room.kuala-lumpur.name': "Kuala Lumpur",
    'room.kuwait-city.name': "Kuwait City",
    'room.kyiv.name': "Kyiv",
    'room.lisbon.name': "Lisbon",
    'room.ljubljana.name': "Ljubljana",
    'room.london-rain.name': "London",
    'room.luxembourg-city.name': "Luxembourg City",
    'room.madrid.name': "Madrid",
    'room.male.name': "Male",
    'room.manama.name': "Manama",
    'room.manila.name': "Manila",
    'room.marrakech.name': "Marrakech",
    'room.minsk.name': "Minsk",
    'room.monaco.name': "Monaco",
    'room.moscow-snow.name': "Moscow",
    'room.muscat.name': "Muscat",
    'room.new-delhi.name': "New Delhi",
    'room.new-york-snow.name': "New York",
    'room.nicosia.name': "Nicosia",
    'room.oslo.name': "Oslo",
    'room.ottawa.name': "Ottawa",
    'room.paris.name': "Paris",
    'room.phnom-penh.name': "Phnom Penh",
    'room.podgorica.name': "Podgorica",
    'room.prague.name': "Prague",
    'room.pyongyang.name': "Pyongyang",
    'room.reykjavik.name': "Reykjavik",
    'room.riga.name': "Riga",
    'room.riyadh.name': "Riyadh",
    'room.rome.name': "Rome",
    'room.sanaa.name': "Sanaa",
    'room.sarajevo.name': "Sarajevo",
    'room.seoul-rain.name': "Seoul",
    'room.skopje.name': "Skopje",
    'room.sofia.name': "Sofia",
    'room.stockholm.name': "Stockholm",
    'room.taipei.name': "Taipei",
    'room.tallinn.name': "Tallinn",
    'room.tashkent.name': "Tashkent",
    'room.tbilisi.name': "Tbilisi",
    'room.tehran.name': "Tehran",
    'room.thimphu.name': "Thimphu",
    'room.tirana.name': "Tirana",
    'room.tokyo.name': "Tokyo",
    'room.ulaanbaatar.name': "Ulaanbaatar",
    'room.valletta.name': "Valletta",
    'room.vienna.name': "Vienna",
    'room.vientiane.name': "Vientiane",
    'room.vilnius.name': "Vilnius",
    'room.warsaw.name': "Warsaw",
    'room.washington-dc.name': "Washington DC",
    'room.yangon.name': "Yangon",
    'room.yerevan.name': "Yerevan",
    'room.zagreb.name': "Zagreb",
    'room.antarctica-aurora.name': "Antarctica Aurora",
    'room.grand-canyon.name': "Grand Canyon",
    'room.iceland-northern-lights.name': "Iceland Northern Lights",
    'room.makkah.name': "Makkah",
    'room.sahara-dunes.name': "Sahara Dunes",
    'room.swiss-alps.name': "Swiss Alps",

    // Navigation
    'nav.previous': 'Previous',
    'nav.next': 'Next',

    // Sound Controls
    'sound.controls': 'Sound Controls',
    'sound.ambient': 'Ambient',
    'sound.master': 'Master',
    'sound.ambient.sounds': 'Ambient Sounds',
    'sound.master.volume': 'Master Volume',
    'sound.ambience.volume': 'Ambience volume (all sounds)',
    'sound.mute.all': 'Mute All',
    'sound.stop.all': 'Stop All Sounds',

    // Prayer Times
    'prayers.getting.location': 'Getting location...',
    'prayers.location.unavailable': 'Location not available',
    'prayers.geolocation.unsupported': 'Geolocation not supported',
    'prayers.title': 'Prayer Times',
    'prayers.current.time': 'Current Prayer Time',
    'prayers.next': 'Next',
    'prayers.at': 'at',
    'prayers.loading': 'Loading prayer times...',
    'prayers.today': 'Today\'s Prayer Times',
    'prayers.current.badge': 'Current',
    'prayers.completed.badge': 'Completed',
    'prayers.disclaimer': 'Calculated for your exact location with the method mosques in your country use. Every mosque sets its own timetable, so yours may differ — especially Fajr and Isha. Follow your mosque.',
    'prayers.method': 'Method',
    'prayers.method.auto': 'Automatic (nearest mosque region)',
    'prayers.asr.standard': 'Standard',
    'prayers.city.placeholder': 'Your city (optional)',
    'prayers.city.search': 'Use city',
    'prayers.source.ip': 'approximate, from internet connection',
    'prayers.source.manual': 'chosen city',

    // Controls Menu
    'controls.title': 'Interactive Components',
    'controls.clock': 'Clock',
    'controls.calendar': 'Islamic Calendar',
    'controls.prayer.times': 'Prayer Times',
    'controls.quran': 'Quran Reader',
    'controls.bukhari': 'Bukhari Hadith',
    'controls.muslim': 'Muslim Hadith',
    'controls.sound': 'Sound Controls',
    'controls.drag.hint': 'Drag components to reposition them. Settings are saved per room.',

    // Ahadith
    'hadith.1.text': 'The believer is not one who eats his fill while his neighbor goes hungry.',
    'hadith.1.source': 'Al-Bukhari',
    'hadith.2.text': 'None of you believes until he loves for his brother what he loves for himself.',
    'hadith.2.source': 'Al-Bukhari',
    'hadith.3.text': 'The best of people are those who benefit others.',
    'hadith.3.source': 'Al-Bukhari',
    'hadith.4.text': 'Whoever believes in Allah and the Last Day should speak good or remain silent.',
    'hadith.4.source': 'Al-Bukhari',
    'hadith.5.text': 'The world is green and beautiful, and Allah has appointed you as His stewards over it.',
    'hadith.5.source': 'Muslim',
    'hadith.6.text': 'A good word is charity.',
    'hadith.6.source': 'Al-Bukhari',
    'hadith.7.text': 'The strong person is not the one who can wrestle someone else down. The strong person is the one who can control himself when he is angry.',
    'hadith.7.source': 'Al-Bukhari',
    'hadith.8.text': 'Whoever does not show mercy to people, Allah will not show mercy to him.',
    'hadith.8.source': 'Al-Bukhari',
    'hadith.9.text': 'The best charity is that given when one has little.',
    'hadith.9.source': 'Al-Bukhari',
    'hadith.10.text': 'Kindness is a mark of faith, and whoever is not kind has no faith.',
    'hadith.10.source': 'Muslim',

    // HadithReader interface
    'hadith.copied': 'Hadith copied to clipboard',
    'hadith.copy.error': 'Failed to copy hadith',
    'hadith.number': 'Hadith',
    'hadith.of': 'of',
    'hadith.narrator': 'Narrator',
    'hadith.reference': 'Reference',
    'hadith.hide.transliteration': 'Hide Transliteration',
    'hadith.show.transliteration': 'Show Transliteration',
    'hadith.copy': 'Copy',
    'hadith.share': 'Share',
    'hadith.previous': 'Previous',
    'hadith.next': 'Next',
    'hadith.none': 'No hadith available.',
    'hadith.no.official.translation': 'No official translation in this language yet — showing the official English translation. Hadith are never machine-translated.',
    'hadith.disclaimer': "All collections on this site are Sunni. Only Sahih al-Bukhari and Sahih Muslim contain sahih hadith only. The other collections contain a mix of sahih, hasan, and da'if hadith. Please check the grading of each hadith before acting upon it.",
    'hadith.disclaimer.languageApology': "I'm sorry if your language doesn't yet have the word-for-word follow feature or the correct translations. Some books or hadith may not have reliable sources or translations in your native language that I know of, so if you can help me improve anything in your language with reliable sources, please contact me below. If not, my sincere apologies.",
    'hadith.auth.sahihOnly': 'Sahih only', 'hadith.auth.mixed': "Mixed: Sahih, Hasan & Da'if", 'hadith.auth.selection': 'Selection from earlier collections',
    'hadith.grade.sahih': 'Sahih', 'hadith.grade.hasan': 'Hasan', 'hadith.grade.daif': "Da'if", 'hadith.grade.mawdu': "Mawdu'", 'hadith.grade.graded': 'Graded', 'hadith.grade.by': 'by',
    'hadith.grade.unavailable': 'Grading not available - verify before acting upon it',
    'hadith.grade.mawdu.warning': "Warning: This hadith is graded fabricated (mawdu'). Do not attribute it to the Prophet ﷺ.",
    'hadith.variant.note': 'Alternate chain (isnad variant) of the previous hadith — sunnah.com gives both chains under one number, so the same text is shown.',
    'hadith.english.missing.note': 'No English translation for this hadith in the source yet — Arabic shown.',
    'hadith.translation.missing.note': 'No translation for this hadith in the chosen official edition yet — Arabic shown.',
    'hadith.no.official.translation.arabic.only': 'No full official translation in this language yet — Arabic only. Choose one of the official translation languages above. Hadith are never machine-translated.',
    'hadith.group.quran': "Qur'an", 'hadith.group.nine': 'The Nine Books', 'hadith.group.primary': 'Other Primary Collections', 'hadith.group.selections': 'Selections',
    'hadith.bukhari': 'Sahih al-Bukhari',
    'hadith.muslim': 'Sahih Muslim',
    'quran.reciter': 'Reciter',
    'player.previous.verse': 'Previous verse',
    'player.next.verse': 'Next verse',
    'player.stop': 'Stop recitation',
    'player.verse': 'Verse',
    'room.not.found': 'Room Not Found',
    'room.back.selector': 'Back to Room Selector',
    'room.lighting': 'Lighting',
    'room.reload.hint': "Reload page if room or Quran isn't loading",
    'calendar.today': "Today's Islamic Date",
    'calendar.next.ramadan': 'Next Ramadan',
    'calendar.upcoming': 'Upcoming Islamic Events',
    'prayers.required': 'Required',
    'prayers.obligatory': 'Obligatory Prayers (Fard)',
    'prayers.optional': 'Optional',
    'prayers.sunnah': 'Sunnah & Nafl Prayers',
    'prayers.rakats': 'rakats',
    'tetris.score': 'Score',
    'tetris.level': 'Level',
    'tetris.blocks': 'Blocks',
    'tetris.game.over': 'Game Over!',
    'tetris.play.again': 'Play Again',
    'tetris.paused': 'Paused - Press P to continue',
    'help.email': 'Email',
    'calendar.title': 'Islamic Calendar',
    'calendar.disclaimer': 'Dates are approximate and may vary based on moon sighting. Please verify with your local Islamic authority.',
    'calendar.ramadan.passed': 'Ramadan has passed this year',
    'time.days': 'days',
    'time.hours': 'hours',
    'time.minutes': 'minutes',
    'prayers.list.title': 'Islamic Prayers',
    'prayers.time.dawn': 'Dawn',
    'prayers.time.midday': 'Midday',
    'prayers.time.afternoon': 'Afternoon',
    'prayers.time.sunset': 'Sunset',
    'prayers.time.night': 'Night',
    'prayers.time.morning': 'Morning',
    'prayers.time.anytime': 'Any time',
    'prayers.time.ramadan.nights': 'Ramadan nights',
    'prayers.time.after.isha': 'After Isha',
    'prayers.time.before.fajr': 'Before Fajr',
    'prayers.time.before.dhuhr': 'Before Dhuhr',
    'prayers.time.after.dhuhr': 'After Dhuhr',
    'prayers.time.after.maghrib': 'After Maghrib',
    'player.play': 'Play',
    'player.pause': 'Pause',
    'room.not.found.text': 'The room could not be found. Please check the URL or go back to the room selector.',
    'tetris.controls': 'Controls: W (rotate) - A/D (move) - S (down) - Space (drop) - P (pause)',
    'tetris.level.hint': 'Place 150 blocks to reach the next level!',
    'tetris.blocks.remaining': 'blocks remaining',
  },
  ru: {
    'clock.adhan.choose': 'Азан (призыв к молитве)', 'clock.alarm': 'Будильник', 'clock.movement': 'Движение', 'clock.options': 'Настройки часов', 'clock.test': 'Тест', 'clock.test.hint': 'Посмотрите, как часы движутся во время молитвы', 'clock.test.stop': 'Остановить тест', 'clock.adhan.madinah': 'Медина (Мечеть Пророка)', 'clock.adhan.beautiful': 'Красивый азан', 'dhikr.art.tally': 'Счётчик', 'dhikr.art.count': 'Счёт', 'dhikr.art.reset': 'Сброс', 'dhikr.art.led': 'LED', 'mat.pattern.squiggle-a': 'Завитки', 'mat.pattern.big-dots': 'Крупные точки', 'mat.pattern.waves-a': 'Волны', 'mat.pattern.polka': 'Горошек', 'mat.pattern.grid-a': 'Сетка', 'mat.pattern.diagonal-a': 'Диагональные полосы', 'mat.pattern.donuts': 'Кольца', 'mat.pattern.contour-a': 'Контурные линии', 'mat.pattern.chevron-a': 'Шеврон', 'mat.pattern.wavy-bands': 'Волнистые полосы', 'mat.pattern.diamond-sparkle': 'Ромбы', 'mat.pattern.striped-checker': 'Полосатая клетка', 'mat.pattern.contour-b': 'Плавные линии', 'mat.pattern.dot-gradient': 'Градиент точек', 'mat.pattern.plus-grid': 'Плюсы', 'mat.pattern.circles-star': 'Круги', 'mat.pattern.diamond-rows': 'Ряды ромбов', 'mat.pattern.chevron-b': 'Тонкий шеврон', 'mat.pattern.fine-grid': 'Мелкая сетка', 'mat.pattern.waves-b': 'Тонкие волны', 'mat.pattern.sunburst': 'Солнечные лучи', 'mat.pattern.diagonal-b': 'Тонкие диагональные полосы', 'mat.pattern.squiggle-b': 'Изогнутые завитки', 'mat.pattern.checkerboard': 'Шахматная клетка', 'mat.pattern.square-dots': 'Квадраты', 'mat.pattern.lattice': 'Решётка', 'mat.pattern.large-grid': 'Крупная сетка', 'mat.pattern.contour-c': 'Волнистые линии', 'mat.pattern.cross-lattice': 'Перекрестная решётка', 'mat.pattern.rect.classic': 'Классический михраб', 'mat.pattern.rect.circles': 'Круглая кайма', 'mat.pattern.rect.vine': 'Кайма с лозой', 'mat.pattern.rect.triangles': 'Треугольная кайма', 'mat.pattern.rect.floral': 'Цветочная кайма', 'mat.pattern.rect.diamonds': 'Ромбовая кайма', 'mat.pattern.rect.dots': 'Точечная кайма', 'mat.pattern.rect.stars': 'Звёздная кайма', 'mat.pattern.rect.stripes': 'Полосатая кайма', 'mat.pattern.rect.checker': 'Клетчатая кайма', 'mat.pattern.rect.lattice': 'Решётчатая кайма', 'mat.pattern.rect.plain': 'Обычный', 'mat.pattern.arch.classic': 'Стёганый', 'mat.pattern.arch.triangles': 'Треугольная решётка', 'mat.pattern.arch.floral': 'Цветочная арка', 'mat.pattern.arch.stars': 'Звёзды', 'mat.pattern.arch.crescent': 'Полумесяц', 'mat.pattern.arch.diamonds': 'Ромбы', 'mat.pattern.arch.medallion': 'Медальон', 'mat.pattern.arch.vine': 'Арка с лозой', 'mat.pattern.arch.dots': 'Точки', 'mat.pattern.arch.mosque': 'Мечеть', 'mat.pattern.arch.geometric': 'Геометрия', 'mat.pattern.arch.plain': 'Обычный',
    'book.text.size': 'Размер текста', 'book.ui.size': 'Размер интерфейса',
    'room.chechnya.name': 'Чечня', 'room.dagestan.name': 'Дагестан', 'room.egypt.name': 'Египет', 'room.georgia.name': 'Грузия', 'room.ingushetia.name': 'Ингушетия',
    'filter.chilling': 'Отдых', 'filter.mechanics': 'Механика', 'filter.transport': 'Транспорт', 'filter.outside': 'На улице',
    'filter.cities': 'Города', 'filter.worlds': 'Миры', 'filter.fantasy': 'Фэнтези', 'filter.games': 'Игры', 'room.game-room.name': 'Игровая комната', "common.close": "Закрыть", "game.play": "Играть", "game.title": "Игровая комната", "game.store": "магазин", "game.records": "рекорды", "game.gallery": "галерея", "game.gallery.locked": "Закрытое видео", "game.pts": "очк.", "game.window": "Игра", "game.shop.free": "Бесплатно", "game.shop.page": "Страница", "game.shop.prev": "Предыдущая страница", "game.shop.next": "Следующая страница", "game.shop.books-styles": "Купить все книги", "game.shop.clocks-styles": "Купить все часы", "game.shop.mats-styles": "Купить все молитвенные коврики", "game.shop.headphones-styles": "Купить все наушники", "game.shop.dhikr-styles": "Купить все предметы зикра", "game.shop.calendars-styles": "Купить все календари", "game.shop.books-patterns": "Купить все узоры и цвета книг", "game.shop.headphones-patterns": "Купить все узоры и цвета наушников", "game.shop.dhikr-patterns": "Купить все узоры и цвета зикра", "game.shop.mats-patterns": "Купить все узоры и цвета ковриков", "game.shop.clocks-patterns": "Купить все узоры и цвета часов", "game.shop.calendars-patterns": "Купить все узоры и цвета календарей", "game.records.choose": "Выберите страну, которую вы представляете", "game.records.players": "игроков", "game.records.change": "Сменить страну", "game.records.country.ingushetia": "Ингушетия", "game.records.country.chechnya": "Чечня", "game.records.country.dagestan": "Дагестан", "game.locked": "Заблокировано — купите в магазине игровой комнаты", 'filter.fantasy.empty': 'Комнаты фэнтези скоро появятся — по мотивам фильмов, мультфильмов, сериалов и аниме.', 'filter.search.rooms': 'Поиск комнат...', "game.sirat.name": "Сират", "game.sirat.how": "Нажимай пальцем или пробелом, чтобы прыгать, избегай булавок и безопасно перейди мост.", "game.sirat.start": "Нажми или пробел, чтобы начать", "game.sirat.pause": "Пауза", "game.sirat.resume": "Продолжить", "game.sirat.restart": "Заново", "game.sirat.paused": "Пауза", "game.sirat.checkpoint": "Контрольная точка", "game.sirat.best": "Рекорд", "game.sirat.dead": "Мяч ударился о булавку!", "game.sirat.dhikr.total": "Всего очков зикра", "game.sirat.dhikr.need": "Нужно", "game.sirat.use.checkpoint": "Использовать на точку", "game.sirat.main.page": "На главную страницу", "game.sirat.keys": "Пробел / нажатие: прыжок · Ctrl: пауза · R: заново с 0", "game.sirat.video": "Видео точки 100", "game.mode.easy": "лёгкий режим", "game.mode.hard": "сложный режим", "game.test.mode": "Тестовый режим — пока ничего не засчитывается", "game.sirat.highscore": "Рекорд", "game.sirat.hard.how": "Сложный режим: двойная скорость. Нажми ещё раз в воздухе для двойного прыжка, даже через булавки в воздухе.", "game.scales.name": "Весы", "game.scales.how": "Двигай корзину мышью или пальцами. Лови дозволенное и избегай харама", "game.scales.hard.how": "Сложный режим: скорость как на 50-й точке лёгкого режима, очки всё равно с 0, и дальше только быстрее.", "game.scales.play": "Играть", "game.scales.bad": "Плохих", "game.scales.dead": "Ты поймал 10 плохих предметов!", "game.scales.win": "Контрольная точка 100 достигнута!", "game.scales.continue": "Продолжить", "game.scales.video": "Видео точки 100", "game.scales.keys": "Мышь / палец: двигать корзину · Ctrl: пауза · R: заново с 0", "game.grave.name": "Могила", "game.grave.how": "Ответь правильно на каждый вопрос. Одна ошибка или конец времени заканчивает игру.", "game.grave.ok": "OK", "game.grave.time": "Осталось времени", "game.grave.dead.wrong": "Неправильный ответ!", "game.grave.dead.time": "Время вышло!", "game.grave.win": "Контрольная точка 100 достигнута!", "game.grave.video": "Видео точки 100", "game.grave.end": "Закончить игру", "game.grave.keys": "Ctrl: пауза · R: заново", "game.heart.name": "Характер", "game.heart.how": "Двигайся клавишами Q/A и D, целься мышью и кликай, чтобы стрелять по чёрным пятнам. Не дай им коснуться твоего сердца.", "game.heart.dead": "Чёрное пятно коснулось твоего сердца!", "game.heart.win": "Контрольная точка 100 достигнута!", "game.heart.wave": "Волна", "game.heart.keys": "Q/A: влево · D: вправо · Мышь: прицел, клик: выстрел · Ctrl: пауза · R: заново с 0", "game.heart.video": "Видео контрольной точки 100", "game.knowledge.name": "Отвлечение", "game.knowledge.how": "Двигай книгу клавишами W/Z, A/Q, S и D. Собери все монеты, съешь арабскую букву, чтобы получить силу на 5 секунд, затем съешь телефон, контроллер, наушники и мышь. Не дай им поймать тебя.", "game.knowledge.dead": "Предмет поймал книгу!", "game.knowledge.win": "Уровень пройден!", "game.knowledge.keys": "W/Z: вверх · A/Q: влево · S: вниз · D: вправо · Ctrl: пауза · R: заново с 0", "game.knowledge.video": "Видео контрольной точки 100", "game.grave.q1": "Сколько раз в день нужно совершать обязательные молитвы (фарз)?", "game.grave.q1.a1": "2 раза", "game.grave.q1.a2": "5 раз", "game.grave.q1.a3": "11 раз", "game.grave.q1.a4": "8 раз", "game.grave.q1.why": "Пять ежедневных фарз-молитв: Фаджр, Зухр, Аср, Магриб и Иша.", "game.grave.q2": "Когда совершают молитву Витр?", "game.grave.q2.a1": "В любое время после Иши до Фаджра", "game.grave.q2.a2": "В любое время дня", "game.grave.q2.a3": "Только после Фаджра", "game.grave.q2.a4": "В белые дни", "game.grave.q2.why": "Витр совершают ночью, после Иши и до Фаджра.", "game.grave.q3": "Что мы говорим перед едой или питьём?", "game.grave.q3.a1": "Альхамдулиллях", "game.grave.q3.a2": "Субханаллах", "game.grave.q3.a3": "Бисмиллях", "game.grave.q3.a4": "Астагфируллах", "game.grave.q3.why": "Перед едой или питьём мы начинаем со слов «Бисмиллях» — с именем Аллаха.", "game.grave.q4": "Что мы читаем для защиты от джиннов?", "game.grave.q4.a1": "Аль-Кахф", "game.grave.q4.a2": "Аль-Фатиха", "game.grave.q4.a3": "Аят аль-Курси", "game.grave.q4.a4": "Последние 3 суры Корана", "game.grave.q4.why": "Аят аль-Курси читают для защиты; кто читает его ночью, тому Аллах даёт хранителя до утра.", "game.grave.q5": "Что мы читаем для защиты от испытаний Даджаля?", "game.grave.q5.a1": "Аль-Кахф", "game.grave.q5.a2": "Аль-Бакара", "game.grave.q5.a3": "Ясин", "game.grave.q5.a4": "Последние 3 суры Корана", "game.grave.q5.why": "Чтение и заучивание первых и/или последних 10 аятов суры Аль-Кахф защищает от испытаний Даджаля.", "game.grave.q6": "Что делает искренний истигфар?", "game.grave.q6.a1": "Удаляет твои грехи", "game.grave.q6.a2": "Защищает тебя от вреда", "game.grave.q6.a3": "Даёт благие дела и благословения", "game.grave.q6.a4": "Всё это", "game.grave.q6.why": "Искренний истигфар приносит прощение, защиту, благие дела и благословения.", "game.grave.q7": "Сколько раз мусульманин должен совершить хадж в жизни?", "game.grave.q7.a1": "Минимум 5 раз", "game.grave.q7.a2": "Каждый год", "game.grave.q7.a3": "Больше 2", "game.grave.q7.a4": "Минимум один раз (если способен)", "game.grave.q7.why": "Хадж обязателен один раз в жизни для того, кто способен совершить путешествие.", "game.grave.q8": "Какие грехи/действия выводят из ислама?", "game.grave.q8.a1": "Ширк", "game.grave.q8.a2": "Самоубийство", "game.grave.q8.a3": "Оставление молитвы", "game.grave.q8.a4": "Все они", "game.grave.q8.why": "Ширк, самоубийство и оставление молитвы — всё это среди самых тяжких дел, выводящих человека из ислама.", "game.grave.q9": "Какие грехи абсолютно непростительны даже после искреннего истигфара?", "game.grave.q9.a1": "Риба", "game.grave.q9.a2": "Зина", "game.grave.q9.a3": "Убийство", "game.grave.q9.a4": "Никакие", "game.grave.q9.why": "Никакие: при искреннем истигфаре и таубе Аллах прощает грехи, поэтому никогда не отчаивайся в Его милости.", "game.grave.q10": "Какому Господу ты служишь?", "game.grave.q10.a1": "Аллаху", "game.grave.q10.why": "Только Аллах — наш Господь, и только Он достоин поклонения.",
    'region.all': 'Все регионы', 'region.europe': 'Европа', 'region.asia': 'Азия',
    'region.africa': 'Африка', 'region.americas.oceania': 'Америка и Океания',
    // Navigation & General
    'app.title': 'Исламские Lofi Комнаты',
    'nav.rooms': 'Комнаты',
    'nav.quran': 'Коран',
    'nav.help': 'Помощь',
    'language.selector': 'Язык',

    // Main page content
    'main.subtitle': 'Выберите ваше мирное убежище для чтения Корана и размышлений. Каждая комната предлагает свою уникальную атмосферу и звуки.',
    'main.message': 'Ассаламу алейкум ва рахматуллахи ва баракатух, дорогие братья и сёстры, у меня не так много знаний в создании сайтов, и у меня нет необходимых денег для инвестирования в мои планы. Поэтому я хотел бы вашей помощи, если вам нравится концепция, которую вы видите перед собой. Я не знаю, как заставить это работать, но мои намерения - привлечь больше мусульман, которые могут просто расслабиться и слушать, изучать или читать Коран в lofi стиле для более спокойных людей. Для людей, которые любят природу, знания и спокойствие ума. Поэтому, пожалуйста, не стесняйтесь помочь мне или использовать мой сайт в полной мере. Пусть Аллах облегчит это для всех вас и пусть Аллах вознаградит всех вас, тем не менее.',
    'main.verse': '"И Он - Тот, Кто ниспосылает дождь с неба, и Мы производим им растительность всякого рода."',
    'main.verse.reference': '- Коран 6:99',
    'main.enter.room': 'Войти в Комнату',

    // Room names and descriptions

    // Room interface
    'room.back': 'Вернуться к Комнатам',
    'info.view': 'Показать подсказки', 'info.all.volume': 'Общая громкость', 'info.favourite': 'Избранное', 'info.dark': 'Тёмный режим', 'info.back': 'Shift — главная страница', 'info.fullscreen': 'Escape — во весь экран', 'info.adhaan': 'Азан', 'info.quran': 'Коран',
    'room.fullscreen': 'Во весь экран',
    'room.exit.fullscreen': 'Выйти из полноэкранного режима',
    'room.quran.click': 'Нажмите на Коран, чтобы начать чтение',
    'room.audio.warning': '⚠️ Аудиофайлы не включены - добавьте свои в /public/sounds/',

    // Quran Reader
    'quran.title': 'Благородный Коран',
    'quran.select.surah': 'Выберите Суру',
    'quran.audio.player': 'Аудиоплеер',
    'quran.settings': 'Настройки Чтения',
    'quran.speed': 'Скорость',
    'quran.repeat.word': 'Повторить каждое слово',
    'quran.repeat.verse': 'Повторить каждый аят',
    'quran.repeat.surah': 'Повторить всю суру',
    'quran.display': 'Настройки Отображения',
    'quran.show.transliteration': 'Показать Транслитерацию',
    'quran.show.translation': 'Показать Перевод',
    'quran.audio.warning': '⚠️ Аудиофайлы не включены',
    'quran.word.click': '💡 Нажмите на любое слово, чтобы повторить его',
    'quran.audio.path': 'Добавьте аудиофайлы в: /public/quran-audio/basit/[surah]/[verse].mp3',

    // Quran verses (Al-Fatihah) - keeping Arabic transliteration the same but translating the translation
    'quran.1.1.transliteration': 'Bismillahi r-rahmani r-raheem',
    'quran.1.1.translation': 'Во имя Аллаха, Милостивого, Милосердного.',
    'quran.1.2.transliteration': 'Alhamdu lillahi rabbi l-\'alameen',
    'quran.1.2.translation': 'Хвала Аллаху, Господу миров.',
    'quran.1.3.transliteration': 'Ar-rahmani r-raheem',
    'quran.1.3.translation': 'Милостивому, Милосердному.',
    'quran.1.4.transliteration': 'Maliki yawmi d-deen',
    'quran.1.4.translation': 'Властелину Дня воздаяния.',
    'quran.1.5.transliteration': 'Iyyaka na\'budu wa iyyaka nasta\'een',
    'quran.1.5.translation': 'Тебе одному мы поклоняемся и Тебя одному молим о помощи.',
    'quran.1.6.transliteration': 'Ihdina s-sirata l-mustaqeem',
    'quran.1.6.translation': 'Веди нас прямым путем.',
    'quran.1.7.transliteration': 'Sirata l-ladheena an\'amta \'alayhim ghayri l-maghdoobi \'alayhim wa la d-dalleen',
    'quran.1.7.translation': 'Путем тех, кого Ты одарил благодатью, не тех, которые находятся под гневом, и не заблудших.',

    // Theme selector
    'theme.title': 'Выберите Вашу Тему',
    'theme.subtitle': 'Выберите тему, которая соответствует вашему настроению и желаемой атмосфере',
    'theme.current': 'Текущая тема',
    'theme.default': 'По умолчанию',
    'theme.spring': 'Весна',
    'theme.summer': 'Лето',
    'theme.autumn': 'Осень',
    'theme.winter': 'Зима',
    'theme.day': 'Дневной цикл',
    'theme.night': 'Ночной цикл',
    'theme.rainy': 'Дождливые дни',

    // Help section
    'help.title': 'Помогите Мне',
    'help.subtitle': 'Поддержите этот проект и помогите мне улучшить его',
    'help.with.money': 'Деньгами',
    'help.with.knowledge': 'Знаниями',
    'help.donation.title': 'Поддержка Пожертвованием',
    'help.donation.subtitle': 'Выберите сумму для поддержки развития этого проекта',
    'help.contact.title': 'Связаться со Мной',
    'help.contact.subtitle': 'Поделитесь своими знаниями, идеями или отзывами',
    'help.open.paypal': 'Открыть PayPal',
    'help.paypal.instructions': 'Скопируйте email и отправьте пожертвование через PayPal приложение или сайт',
    'help.phone': 'Телефон',
    'help.contact.message': 'Не стесняйтесь обращаться с предложениями, отчётами об ошибках или если вы хотите внести свой вклад в проект!',

    // Ahadith
    'hadith.1.text': 'Верующий не тот, кто ест досыта, пока его сосед голодает.',
    'hadith.1.source': 'Аль-Бухари',
    'hadith.2.text': 'Никто из вас не уверует, пока не полюбит для своего брата то, что любит для себя.',
    'hadith.2.source': 'Аль-Бухари',
    'hadith.3.text': 'Лучшие из людей - те, кто приносит пользу другим.',
    'hadith.3.source': 'Аль-Бухари',
    'hadith.4.text': 'Кто верит в Аллаха и Последний день, пусть говорит хорошее или молчит.',
    'hadith.4.source': 'Аль-Бухари',
    'hadith.5.text': 'Мир зелен и прекрасен, и Аллах назначил вас Своими попечителями над ним.',
    'hadith.5.source': 'Муслим',
    'hadith.6.text': 'Доброе слово - это милостыня.',
    'hadith.6.source': 'Аль-Бухари',
    'hadith.7.text': 'Сильный не тот, кто может свалить кого-то. Сильный тот, кто может контролировать себя, когда гневается.',
    'hadith.7.source': 'Аль-Бухари',
    'hadith.8.text': 'Кто не проявляет милосердия к людям, тому Аллах не проявит милосердия.',
    'hadith.8.source': 'Аль-Бухари',
    'hadith.9.text': 'Лучшая милостыня - та, что дается при малом достатке.',
    'hadith.9.source': 'Аль-Бухари',
    'hadith.10.text': 'Доброта - признак веры, и у кого нет доброты, у того нет веры.',
    'hadith.10.source': 'Муслим',

    // HadithReader interface
    'hadith.copied': 'Хадис скопирован в буфер обмена',
    'hadith.copy.error': 'Не удалось скопировать хадис',
    'hadith.number': 'Хадис',
    'hadith.of': 'из',
    'hadith.narrator': 'Рассказчик',
    'hadith.reference': 'Ссылка',
    'hadith.hide.transliteration': 'Скрыть транслитерацию',
    'hadith.show.transliteration': 'Показать транслитерацию',
    'hadith.copy': 'Копировать',
    'hadith.share': 'Поделиться',
    'hadith.previous': 'Предыдущий',
    'hadith.next': 'Следующий',

    // Clicker Game
    'clicker.title': 'Кликер Аркада',
    'clicker.instruction': 'Нажмите на подарочную упаковку, чтобы открыть её!',
    'clicker.dhikr.reminder': 'Никогда не забывайте делать зикр',
    'clicker.clicks.remaining': 'Кликов осталось',
    'clicker.clicked.times': 'Вы кликнули {count} раз!',
    'clicker.gift.opened': 'Подарок Открыт!',
    'clicker.open.another': 'Открыть Ещё Подарок',

    // Recitation Controls
    'recitation.start': 'Начать Чтение Корана',
    'recitation.start.fatihah': 'Начать Аль-Фатиха',
    'recitation.surah.verse': 'Сура {surah}, Аят {verse}',
    'recitation.audio.warning': '⚠️ Аудиофайлы не включены - добавьте в /public/quran-audio/',

    // Navigation
    'navigation.back': 'Назад',

    // QuranReader Interface
    'quran.select.surah.placeholder': 'Выберите Суру',
    'quran.show.transliteration.label': 'Показать транслитерацию',
    'quran.show.translation.label': 'Показать перевод',
    'quran.transliteration.info': 'Научная транслитерация с диакритиками: ḥ, ṣ, ḍ, ṭ, ẓ, ʿ (айн), ʾ (хамза)',
    'quran.loading': 'Загрузка…',
    'quran.error': 'Ошибка',
    'quran.no.verses': 'Аяты не загружены.',
    'quran.close': 'Закрыть',
    'quran.transliteration.section': 'Транслитерация',
    'quran.translation.section': 'Перевод',

    // Interactive Components
    'component.quran.tooltip': 'Нажмите для чтения Корана',
    'component.calendar.tooltip': 'Исламский календарь',
    'component.prayers.tooltip': 'Нажмите для времени намазов',
    'component.bukhari.tooltip': 'Сахих аль-Бухари',
    'component.muslim.tooltip': 'Сахих Муслим',
    'component.sound.tooltip': 'Настройки звука',
    'widget.resize': 'Тяните угол, чтобы изменить размер',
    'widget.rotate': 'Тяните, чтобы повернуть, двойной щелчок — сброс', 'widget.settings': 'Настройки значка', 'widget.example': 'Пример', 'widget.copyAll': 'Скопировать стиль во все комнаты', 'widget.addPreset': 'Добавить в пресет', 'widget.presets': 'Пресеты', 'widget.preset': 'Пресет', 'widget.addToRoom': 'Добавить в эту комнату', 'widget.copiedAll': 'Скопировано во все комнаты', 'widget.presetAdded': 'Пресет сохранён', 'widget.presetApplied': 'Пресет добавлен в эту комнату', 'widget.deletePreset': 'Удалить пресет', 'widget.addNewPreset': 'Добавить новый пресет', 'widget.presetDeleted': 'Пресет удалён', 'dhikr.colour.feather': 'Цвет перьев / ниток / кисточки', 'widget.section.patterns': 'Узоры', 'widget.section.colors': 'Цвета', 'widget.section.styles': 'Стили / формы', 'widget.perspective': 'Перспектива', 'widget.perspective.depth': 'Глубина', 'widget.perspective.hint': 'Тяните ручку внизу слева от значка: первое движение решает — вбок только точка зрения, вверх/вниз только глубина.', 'widget.perspective.drag': 'Тяните для перспективы: вбок — точка зрения, вверх/вниз — глубина', 'widget.pattern.none': 'Без узора', 'widget.pattern.dots': 'Точки', 'widget.pattern.grid': 'Сетка', 'widget.pattern.diagonal': 'Диагональные полосы', 'widget.pattern.diamonds': 'Ромбы', 'widget.pattern.waves': 'Волны', 'widget.pattern.rings': 'Кольца', 'widget.pattern.sparkle': 'Блёстки', 'dhikr.pattern.plain': 'Обычные', 'dhikr.pattern.wood': 'Дерево', 'dhikr.pattern.marble': 'Мрамор', 'dhikr.pattern.dots': 'Точки', 'dhikr.pattern.stripes': 'Полосы', 'dhikr.pattern.sparkle': 'Блёстки', 'dhikr.pose': 'Поза чёток', 'dhikr.pose.draped': 'Свисающая петля', 'dhikr.pose.hanging': 'Висящая петля', 'dhikr.pose.lying': 'Лежащие', 'dhikr.pose.hint': 'Перетаскивайте каждую бусину и часть хвоста в примере; нитки и кисточка висят и гнутся, как настоящий шнур, и всё останется там, где вы оставите.', 'dhikr.pose.ball': 'Перетащить эту бусину', 'dhikr.pose.tail': 'Перетащить эту часть хвоста', 'dhikr.material': 'Стиль бусин', 'dhikr.material.shiny': 'Блестящие', 'dhikr.material.woody': 'Деревянные', 'dhikr.material.marble': 'Мраморные', 'dhikr.material.stone': 'Каменные', 'dhikr.material.combo': 'Мелкие + крупные бирюзовые бочонки', 'dhikr.extras': 'Украшения хвоста', 'dhikr.extras.feather': 'Перья + бусины', 'dhikr.extras.strings': 'Нитки', 'dhikr.extras.balls': 'Только бусины', 'dhikr.extras.feather-no-balls': 'Перья без бусин', 'dhikr.extras.tassel': 'Длинная кисточка', 'dhikr.extras.none': 'Нет', 'dhikr.colour.balls': 'Цвет бусин', 'dhikr.colour.extras': 'Цвет украшений', 'dhikr.holder': 'Держатель перьев', 'dhikr.holder.gold': 'Золото', 'dhikr.holder.silver': 'Серебро', 'dhikr.digital.style': 'Стиль цифрового счётчика', 'dhikr.digital.diamond': 'Бриллианты и жемчуг', 'dhikr.digital.colour-buttons': 'Цветные кнопки, чёрный внутри', 'dhikr.digital.same-colour': 'Один цвет, ремешок', 'dhikr.digital.phone': 'Счётчик в телефоне', 'dhikr.digital.ring': 'Кольцо со счётчиком', 'dhikr.digital.ring-plain': 'Обычное кольцо без счётчика', 'dhikr.digital.handheld': 'Ручной с кисточкой', 'dhikr.colour.body': 'Цвет корпуса', 'dhikr.colour.buttons': 'Цвет кнопок / украшений', 'dhikr.colour.phone': 'Цвет телефона', 'dhikr.colour.interface': 'Цвет интерфейса', 'dhikr.colour.ring': 'Цвет кольца', 'dhikr.colour.tassel': 'Цвет кисточки', 'book.form.name.original': 'Обычная', 'book.form.name.flat': 'Плашмя', 'book.form.name.standing': 'Стоя',
    'mat.design.ornate': 'Узорный коврик', 'mat.design.quilted': 'Стёганый коврик', 'mat.design.rolled': 'Свёрнутый коврик', 'mat.perspective': 'Перспектива на полу', 'mat.perspective.depth': 'Глубина', 'mat.perspective.hint': 'Тяните ручку внизу слева от коврика: первое движение решает — вбок только точка зрения, вверх/вниз только глубина.', 'mat.perspective.drag': 'Тяните для перспективы: вбок — точка зрения, вверх/вниз — глубина', 'mat.pov.above': 'Сверху', 'mat.pov.behind': 'Сзади', 'mat.pov.left': 'Слева', 'mat.pov.right': 'Справа', 'mat.colour': 'Цвет коврика', 'mat.colour.mat': 'Цвет коврика', 'mat.colour.pattern': 'Цвет узора', 'mat.pattern': 'Узор коврика', 'mat.pattern.flowers': 'Цветы', 'mat.pattern.none': 'Без узора',
    'dhikr.tooltip': 'Счётчик зикра', 'sound.design.headphones': 'Накладные наушники', 'sound.design.earbuds': 'Беспроводные наушники', 'sound.design.sport': 'Спортивные наушники', 'sound.design.speaker': 'Bluetooth-колонка', 'sound.design.studio': 'Студийный монитор', 'sound.design.party': 'Вечериночная колонка', 'sound.design.wired': 'Проводные наушники', 'sound.colour': 'Цвет значка звука', 'dhikr.title': 'Счётчик зикра', 'dhikr.design.beads': 'Зелёные чётки', 'dhikr.design.stone': 'Каменные чётки', 'dhikr.design.digital': 'Цифровой счётчик', 'dhikr.colour': 'Цвет счётчика зикра', 'dhikr.count': 'Счёт', 'dhikr.reset': 'Сброс', 'dhikr.record': 'Рекорд', 'dhikr.examples': 'Примеры', 'dhikr.examples.title': 'Напоминание о зикре', 'dhikr.close': 'Закрыть', 'controls.dhikr': 'Счётчик зикра', 'dhikr.example.1': 'Слава Аллаху.', 'dhikr.example.2': 'Хвала Аллаху.', 'dhikr.example.3': 'Нет бога, кроме Аллаха.', 'dhikr.example.4': 'Аллах Велик.', 'dhikr.example.5': 'Прошу прощения у Аллаха.', 'dhikr.example.6': 'Нет силы и мощи, кроме как от Аллаха.', 'dhikr.example.7': 'Слава и хвала Аллаху.', 'dhikr.example.8': 'Слава Аллаху Великому.', 'dhikr.examples.verse': '«Воистину, в поминании Аллаха находят покой сердца» [ар-Ра\'д 13:28]',
    'controls.nasai': 'Сунан ан-Насаи', 'controls.abudawud': 'Сунан Абу Дауда', 'controls.tirmidhi': 'Джами ат-Тирмизи', 'controls.ibnmajah': 'Сунан Ибн Маджи', 'controls.malik': 'Муватта Малика', 'controls.ahmed': 'Муснад Ахмада', 'controls.darimi': 'Сунан ад-Дарими', 'hadith.topics.count': 'хадисов', 'hadith.search.number': 'Перейти к хадису №', 'hadith.go': 'Перейти', 'hadith.go.back': 'Назад', 'quran.topics.count': 'сур', 'quran.search.placeholder': 'Номер или название суры (напр. 2, Аль-Бакара, 2:255)', 'quran.favourites': 'Избранные аяты', 'quran.favourites.empty': 'Пока нет избранных аятов. Отметьте аят звездой при чтении.', 'quran.favourite.toggle': 'Аят в избранное', 'quran.verses.count': 'аятов', 'hadith.to': 'до', 'hadith.favourites': 'Избранные хадисы', 'hadith.favourites.empty': 'В этой книге пока нет избранного. Отметьте хадис звездой при чтении.', 'hadith.favourite.toggle': 'В избранное', 'hadith.partial.note': 'частичное издание (главы 8–30 пока недоступны)', 'hadith.arabic.only.note': 'Только по-арабски — официального перевода этой книги пока нет.', 'hadith.search.word.placeholder': 'Слово или номер хадиса (напр. мисвак)', 'quran.search.word.placeholder': 'Слово, сура или аят (напр. милость, 2:255)', 'book.search.searching': 'Поиск по всей книге…', 'book.search.results': 'результатов', 'book.search.showing.first': 'показаны первые', 'book.search.none': 'Нет совпадений для',
    'book.form.flat': 'Положить книгу плашмя', 'book.form.standing': 'Поставить книгу', 'book.form.original': 'Обычная книга', 'book.colour': 'Цвет книги', 'book.colour.custom': 'Выбрать любой цвет',
    'calendar.shape.front': 'Календарь спереди', 'calendar.shape.left-wall': 'Календарь на левой стене', 'calendar.shape.right-wall': 'Календарь на правой стене', 'calendar.colour': 'Цвет календаря', 'calendar.colour.custom': 'Выбрать любой цвет',
    'clock.round': 'Круглые часы', 'clock.format.square-text': 'Квадратные часы с текстом', 'clock.format.round-analog': 'Круглые аналоговые часы', 'clock.format.round-digital': 'Круглые цифровые часы', 'clock.format.square-digital': 'Квадратные цифровые часы', 'clock.format.round': 'Круглые часы', 'clock.format.digital': 'Цифровой будильник', 'clock.format.pocket': 'Карманные часы', 'clock.format.wrist': 'Наручные часы', 'clock.format.alarm': 'Будильник', 'clock.format.grandfather': 'Напольные часы', 'clock.format.cuckoo': 'Часы с кукушкой', 'clock.format.hourglass': 'Песочные часы молитвы', 'clock.colour.rim': 'Цвет ободка (вокруг циферблата)', 'clock.colour.original': 'Исходный цвет ободка', 'clock.face.dark': 'Тёмный циферблат', 'clock.colour.body': 'Цвет корпуса (корпус / ремешок)', 'clock.colour.accent': 'Цвет ходовых частей (маятник / гири / цепочка)', 'clock.colour.digits': 'Цвет цифр', 'clock.colour.originalExtra': 'Исходный цвет', 'clock.material': 'Материал (только корпус)', 'clock.material.none': 'Без материала', 'clock.material.leather': 'Кожа', 'clock.material.wood': 'Дерево', 'clock.material.stone': 'Камень', 'clock.material.bricks': 'Кирпич', 'clock.material.solid': 'Сплошной', 'clock.material.shiny': 'Блестящий', 'clock.material.glass': 'Стекло', 'clock.square': 'Квадратные часы', 'clock.colour': 'Цвет часов',
    'clock.colour.black': 'Чёрный', 'clock.colour.transparent': 'Прозрачный', 'clock.colour.white': 'Белый', 'clock.colour.gold': 'Золотой',

    // Room filters
    'filter.all': 'Все', 'filter.favourites': 'Избранное', 'filter.cantchoose': 'Не могу выбрать', 'filter.favourites.empty': 'Пока нет избранных комнат — нажмите звезду на комнате.',
    'sound.cooking': 'Готовка', 'sound.dishes': 'Посуда', 'sound.match': 'Матч', 'sound.people': 'Голоса людей', 'sound.mumbling': 'Голоса семьи', 'sound.traffic': 'Движение', 'sound.basketball': 'Баскетбольный матч', 'sound.tennis': 'Теннисный матч', 'sound.badminton': 'Зал бадминтона', 'sound.lake': 'Вода озера',
    'sound.american-football': 'Американский футбол', 'sound.archery': 'Стрельба из лука', 'sound.bowling': 'Боулинг', 'sound.boxing': 'Бокс', 'sound.chess': 'Шахматные фигуры', 'sound.cycling': 'Велосипед', 'sound.fishing': 'Рыболовная катушка', 'sound.golf': 'Удары в гольфе', 'sound.weights': 'Гири', 'sound.ice-hockey': 'Хоккей', 'sound.skateboard': 'Скейтборд', 'sound.skiing': 'Лыжи', 'sound.surf': 'Волны для сёрфинга', 'sound.swimming': 'Бассейн', 'sound.table-tennis': 'Настольный теннис', 'sound.volleyball': 'Волейбол',
    'sound.bus-cozy': 'Уютный автобус', 'sound.bus-noisy': 'Шумный автобус', 'sound.plane-cabin': 'Салон самолёта', 'sound.plane-flying': 'Летящий самолёт', 'sound.plane-quiet': 'Тихий самолёт', 'sound.tram-cozy': 'Уютный трамвай', 'sound.tram-full': 'Полный трамвай', 'sound.tram-silent': 'Тихий трамвай', 'sound.train-empty': 'Пустой поезд', 'sound.train-cozy': 'Уютный поезд',
    'sound.boat-cozy': 'Уютная лодка', 'sound.boat-sailing': 'Парусная лодка', 'sound.boat-pirate': 'Пиратский корабль', 'sound.boat-cruise': 'Круизный салон', 'sound.car-driving': 'Едущая машина', 'sound.car-redlight': 'Светофор', 'sound.car-riding': 'Поездка на машине',
    'alive.title': 'Животные',
    'alive.bees': 'Пчёлы', 'alive.big-cat': 'Большая кошка', 'alive.birds': 'Птицы', 'alive.cats': 'Кошки',
    'alive.chickens': 'Курицы', 'alive.cockatiels': 'Кореллы', 'alive.cows': 'Коровы',
    'alive.crickets': 'Сверчки', 'alive.crows': 'Вороны', 'alive.dogs': 'Собаки', 'alive.dolphins': 'Дельфины',
    'alive.fish': 'Рыбы', 'alive.goats': 'Козы', 'alive.hen': 'Курица', 'alive.horses': 'Лошади',
    'alive.humans': 'Люди', 'alive.hyenas': 'Гиены', 'alive.monkey': 'Обезьяна', 'alive.mosquitoes': 'Комары', 'alive.owl': 'Сова', 'alive.budgies': 'Волнистые попугайчики',
    'alive.sheep': 'Овцы', 'alive.snakes': 'Змеи', 'alive.toad': 'Жаба',
    'alive.whales': 'Киты', 'alive.wolves': 'Волки',
    'filter.places': 'Места',
    'filter.hobbies': 'Хобби',
    'filter.sports': 'Спорт',

    // Navigation
    'nav.previous': 'Предыдущая',
    'nav.next': 'Следующая',

    // Sound Controls
    'sound.controls': 'Управление звуком',
    'sound.ambient': 'Эмбиент',
    'sound.master': 'Общий',
    'sound.ambient.sounds': 'Фоновые звуки',
    'sound.master.volume': 'Общая громкость',
    'sound.ambience.volume': 'Громкость фона (все звуки)',
    'sound.mute.all': 'Отключить все',
    'sound.stop.all': 'Остановить все звуки',

    // Prayer Times
    'prayers.getting.location': 'Получение местоположения...',
    'prayers.location.unavailable': 'Местоположение недоступно',
    'prayers.geolocation.unsupported': 'Геолокация не поддерживается',
    'prayers.title': 'Время Намазов',
    'prayers.current.time': 'Текущий Намаз',
    'prayers.next': 'Следующий',
    'prayers.at': 'в',
    'prayers.loading': 'Загрузка времени намазов...',
    'prayers.today': 'Сегодняшние Намазы',
    'prayers.current.badge': 'Текущий',
    'prayers.completed.badge': 'Завершён',
    'prayers.disclaimer': 'Рассчитано для вашего точного местоположения методом, который используют мечети вашего региона, чтобы время максимально совпадало с ближайшей мечетью. Мечеть может отличаться на несколько минут.',
    'prayers.method': 'Метод',
    'prayers.method.auto': 'Автоматически (регион ближайшей мечети)',
    'prayers.asr.standard': 'Стандартный',
    'prayers.city.placeholder': 'Ваш город (необязательно)',
    'prayers.city.search': 'Использовать город',
    'prayers.source.ip': 'приблизительно, по интернет-соединению',
    'prayers.source.manual': 'выбранный город',

    // Controls Menu
    'controls.title': 'Интерактивные Компоненты',
    'controls.clock': 'Часы',
    'controls.calendar': 'Исламский Календарь',
    'controls.prayer.times': 'Время Намазов',
    'controls.quran': 'Чтение Корана',
    'controls.bukhari': 'Хадисы Бухари',
    'controls.muslim': 'Хадисы Муслим',
    'controls.sound': 'Управление Звуком',
    'controls.drag.hint': 'Перетаскивайте компоненты для изменения их положения. Настройки сохраняются для каждой комнаты.',
  },
  nl: {
    'clock.adhan.choose': 'Adhan (oproep tot gebed)', 'clock.alarm': 'Alarm', 'clock.movement': 'Beweging', 'clock.options': 'Klokopties', 'clock.test': 'Test', 'clock.test.hint': 'Zie hoe de klok beweegt op gebedstijd', 'clock.test.stop': 'Test stoppen', 'clock.adhan.madinah': 'Medina (Moskee van de Profeet)', 'clock.adhan.beautiful': 'Mooie adhan', 'dhikr.art.tally': 'Teller', 'dhikr.art.count': 'Tel', 'dhikr.art.reset': 'Reset', 'dhikr.art.led': 'LED', 'component.bukhari.tooltip': 'Sahih al-Bukhari', 'component.calendar.tooltip': 'Islamitische kalender', 'component.muslim.tooltip': 'Sahih Muslim', 'component.sound.tooltip': 'Geluidsinstellingen', 'controls.prayer.times': 'Gebedstijden', 'sound.controls': 'Geluidsinstellingen', 'mat.pattern.squiggle-a': 'Kronkels', 'mat.pattern.big-dots': 'Grote stippen', 'mat.pattern.waves-a': 'Golven', 'mat.pattern.polka': 'Stippen', 'mat.pattern.grid-a': 'Raster', 'mat.pattern.diagonal-a': 'Diagonale strepen', 'mat.pattern.donuts': 'Ringen', 'mat.pattern.contour-a': 'Contourlijnen', 'mat.pattern.chevron-a': 'Chevron', 'mat.pattern.wavy-bands': 'Golvende banden', 'mat.pattern.diamond-sparkle': 'Ruiten', 'mat.pattern.striped-checker': 'Gestreepte ruit', 'mat.pattern.contour-b': 'Vloeiende lijnen', 'mat.pattern.dot-gradient': 'Stipverloop', 'mat.pattern.plus-grid': 'Plusjes', 'mat.pattern.circles-star': 'Cirkels', 'mat.pattern.diamond-rows': 'Rijen ruiten', 'mat.pattern.chevron-b': 'Dunne chevron', 'mat.pattern.fine-grid': 'Fijn raster', 'mat.pattern.waves-b': 'Dunne golven', 'mat.pattern.sunburst': 'Zonnestralen', 'mat.pattern.diagonal-b': 'Dunne diagonale strepen', 'mat.pattern.squiggle-b': 'Gebogen kronkels', 'mat.pattern.checkerboard': 'Schaakbord', 'mat.pattern.square-dots': 'Vierkanten', 'mat.pattern.lattice': 'Vlechtwerk', 'mat.pattern.large-grid': 'Groot raster', 'mat.pattern.contour-c': 'Golvende lijnen', 'mat.pattern.cross-lattice': 'Kruisvlechtwerk', 'mat.pattern.rect.classic': 'Klassieke mihrab', 'mat.pattern.rect.circles': 'Cirkelrand', 'mat.pattern.rect.vine': 'Rankrand', 'mat.pattern.rect.triangles': 'Driehoekrand', 'mat.pattern.rect.floral': 'Bloemenrand', 'mat.pattern.rect.diamonds': 'Ruitrand', 'mat.pattern.rect.dots': 'Stippenrand', 'mat.pattern.rect.stars': 'Sterrenrand', 'mat.pattern.rect.stripes': 'Gestreept rand', 'mat.pattern.rect.checker': 'Ruitjesrand', 'mat.pattern.rect.lattice': 'Vlechtrand', 'mat.pattern.rect.plain': 'Effen', 'mat.pattern.arch.classic': 'Gewatteerd', 'mat.pattern.arch.triangles': 'Driehoekvlechtwerk', 'mat.pattern.arch.floral': 'Bloemenboog', 'mat.pattern.arch.stars': 'Sterren', 'mat.pattern.arch.crescent': 'Halve maan', 'mat.pattern.arch.diamonds': 'Ruiten', 'mat.pattern.arch.medallion': 'Medaljon', 'mat.pattern.arch.vine': 'Rankboog', 'mat.pattern.arch.dots': 'Stippen', 'mat.pattern.arch.mosque': 'Moskee', 'mat.pattern.arch.geometric': 'Geometrisch', 'mat.pattern.arch.plain': 'Effen',
    'book.text.size': 'Tekstgrootte', 'book.ui.size': 'UI-grootte', 'sound.ambience.volume': 'Sfeervolume (alle geluiden)',
    'room.chechnya.name': 'Tsjetsjenië', 'room.dagestan.name': 'Dagestan', 'room.egypt.name': 'Egypte', 'room.georgia.name': 'Georgië', 'room.ingushetia.name': 'Ingoesjetië',
    'widget.resize': 'Sleep de hoek om te vergroten of verkleinen',
    'widget.rotate': 'Sleep om te draaien, dubbelklik om te resetten', 'widget.settings': 'Icooninstellingen', 'widget.example': 'Voorbeeld', 'widget.copyAll': 'Stijl naar alle kamers kopiëren', 'widget.addPreset': 'Aan preset toevoegen', 'widget.presets': 'Presets', 'widget.preset': 'Preset', 'widget.addToRoom': 'Aan deze kamer toevoegen', 'widget.copiedAll': 'Naar alle kamers gekopieerd', 'widget.presetAdded': 'Preset opgeslagen', 'widget.presetApplied': 'Preset aan deze kamer toegevoegd', 'widget.deletePreset': 'Preset verwijderen', 'widget.addNewPreset': 'Nieuwe preset toevoegen', 'widget.presetDeleted': 'Preset verwijderd', 'dhikr.colour.feather': 'Kleur veren / koordjes / kwast', 'widget.section.patterns': 'Patronen', 'widget.section.colors': 'Kleuren', 'widget.section.styles': 'Stijlen / vormen', 'widget.perspective': 'Perspectief', 'widget.perspective.depth': 'Diepte', 'widget.perspective.hint': 'Sleep de greep linksonder het icoon: de eerste beweging beslist — zijwaarts alleen het standpunt, omhoog/omlaag alleen de diepte.', 'widget.perspective.drag': 'Sleep voor perspectief: zijwaarts voor standpunt, omhoog/omlaag voor diepte', 'widget.pattern.none': 'Geen patroon', 'widget.pattern.dots': 'Stippen', 'widget.pattern.grid': 'Raster', 'widget.pattern.diagonal': 'Diagonale strepen', 'widget.pattern.diamonds': 'Ruiten', 'widget.pattern.waves': 'Golven', 'widget.pattern.rings': 'Ringen', 'widget.pattern.sparkle': 'Glitter', 'dhikr.pattern.plain': 'Effen', 'dhikr.pattern.wood': 'Houtnerf', 'dhikr.pattern.marble': 'Marmer', 'dhikr.pattern.dots': 'Stippen', 'dhikr.pattern.stripes': 'Strepen', 'dhikr.pattern.sparkle': 'Glitter', 'dhikr.pose': 'Kralenhouding', 'dhikr.pose.draped': 'Gedrapeerde lus', 'dhikr.pose.hanging': 'Hangende lus', 'dhikr.pose.lying': 'Plat liggend', 'dhikr.pose.hint': 'Sleep elke kraal en elk staartdeel in het voorbeeld om de kralen te poseren; de koordjes en kwast hangen en buigen als echt koord, en alles blijft waar je het laat.', 'dhikr.pose.ball': 'Sleep deze kraal', 'dhikr.pose.tail': 'Sleep dit staartdeel', 'dhikr.material': 'Kralenstijl', 'dhikr.material.shiny': 'Glanzend', 'dhikr.material.woody': 'Hout', 'dhikr.material.marble': 'Marmer', 'dhikr.material.stone': 'Steen', 'dhikr.material.combo': 'Klein + groot turkoois tonnetje', 'dhikr.extras': 'Staart-extra’s', 'dhikr.extras.feather': 'Veren + kralen', 'dhikr.extras.strings': 'Koordjes', 'dhikr.extras.balls': 'Alleen kralen', 'dhikr.extras.feather-no-balls': 'Veren, geen kralen', 'dhikr.extras.tassel': 'Lange kwastkoordjes', 'dhikr.extras.none': 'Geen', 'dhikr.colour.balls': 'Kleur kralen', 'dhikr.colour.extras': 'Kleur extra’s', 'dhikr.holder': 'Verenhouder', 'dhikr.holder.gold': 'Goud', 'dhikr.holder.silver': 'Zilver', 'dhikr.digital.style': 'Stijl digitale teller', 'dhikr.digital.diamond': 'Diamanten en parels', 'dhikr.digital.colour-buttons': 'Kleurknoppen, zwart vanbinnen', 'dhikr.digital.same-colour': 'Eén kleur, bandje', 'dhikr.digital.phone': 'Telefoonteller', 'dhikr.digital.ring': 'Ring met teller', 'dhikr.digital.ring-plain': 'Gewone ring zonder teller', 'dhikr.digital.handheld': 'Handteller met kwast', 'dhikr.colour.body': 'Kleur behuizing', 'dhikr.colour.buttons': 'Kleur knoppen / extra’s', 'dhikr.colour.phone': 'Kleur telefoon', 'dhikr.colour.interface': 'Kleur interface', 'dhikr.colour.ring': 'Kleur ring', 'dhikr.colour.tassel': 'Kleur kwast', 'book.form.name.original': 'Origineel', 'book.form.name.flat': 'Plat', 'book.form.name.standing': 'Staand',
    'mat.design.ornate': 'Versierd gebedskleed', 'mat.design.quilted': 'Gewatteerd gebedskleed', 'mat.design.rolled': 'Oprold gebedskleed', 'mat.perspective': 'Grondperspectief', 'mat.perspective.depth': 'Diepte', 'mat.perspective.hint': 'Sleep de greep linksonder het kleed: de eerste beweging beslist — zijwaarts alleen het standpunt, omhoog/omlaag alleen de diepte.', 'mat.perspective.drag': 'Sleep voor perspectief: zijwaarts voor standpunt, omhoog/omlaag voor diepte', 'mat.pov.above': 'Van boven', 'mat.pov.behind': 'Van achteren', 'mat.pov.left': 'Van links', 'mat.pov.right': 'Van rechts', 'mat.colour': 'Kleur gebedskleed', 'mat.colour.mat': 'Kleur kleed', 'mat.colour.pattern': 'Kleur patroon', 'mat.pattern': 'Patroon gebedskleed', 'mat.pattern.flowers': 'Bloemen', 'mat.pattern.none': 'Geen patroon',
    'dhikr.tooltip': 'Dhikr-teller', 'sound.design.headphones': 'Over-ear koptelefoon', 'sound.design.earbuds': 'Draadloze oortjes', 'sound.design.sport': 'Sport-oortjes', 'sound.design.speaker': 'Bluetooth-speaker', 'sound.design.studio': 'Studiomonitor', 'sound.design.party': 'Feestspeaker', 'sound.design.wired': 'Bedrade oortjes', 'sound.colour': 'Kleur geluidsicoon', 'dhikr.title': 'Dhikr-teller', 'dhikr.design.beads': 'Groene gebedskralen', 'dhikr.design.stone': 'Stenen gebedskralen', 'dhikr.design.digital': 'Digitale teller', 'dhikr.colour': 'Kleur dhikr-teller', 'dhikr.count': 'Tel', 'dhikr.reset': 'Reset', 'dhikr.record': 'Record', 'dhikr.examples': 'Voorbeelden', 'dhikr.examples.title': 'Dhikr-herinnering', 'dhikr.close': 'Sluiten', 'controls.dhikr': 'Dhikr-teller', 'dhikr.example.1': 'Glorie aan Allah.', 'dhikr.example.2': 'Lof aan Allah.', 'dhikr.example.3': 'Er is geen god behalve Allah.', 'dhikr.example.4': 'Allah is de Grootste.', 'dhikr.example.5': 'Ik vraag Allah om vergeving.', 'dhikr.example.6': 'Er is geen kracht en geen macht behalve bij Allah.', 'dhikr.example.7': 'Glorie en lof aan Allah.', 'dhikr.example.8': 'Glorie aan Allah, de Grootste.', 'dhikr.examples.verse': '"Voorwaar, in de gedachtenis aan Allah vinden de harten rust" [ar-Ra\'d 13:28]',
    'controls.nasai': 'Sunan an-Nasa\'i', 'controls.abudawud': 'Sunan Abi Dawud', 'controls.tirmidhi': 'Jami at-Tirmidhi', 'controls.ibnmajah': 'Sunan Ibn Majah', 'controls.malik': 'Muwatta Malik', 'controls.ahmed': 'Musnad Ahmad', 'controls.darimi': 'Sunan ad-Darimi', 'hadith.topics.count': 'hadiths', 'hadith.search.number': 'Ga naar hadithnummer', 'hadith.go': 'Ga', 'hadith.go.back': 'Terug', 'quran.topics.count': 'soera\'s', 'quran.search.placeholder': 'Zoek soeranummer of -naam (bijv. 2, Al-Baqarah, 2:255)', 'quran.favourites': 'Favoriete verzen', 'quran.favourites.empty': 'Nog geen favoriete verzen. Markeer een vers met een ster tijdens het lezen.', 'quran.favourite.toggle': 'Dit vers favoriet maken', 'quran.verses.count': 'verzen', 'hadith.to': 'tot', 'hadith.favourites': 'Favoriete hadiths', 'hadith.favourites.empty': 'Nog geen favorieten in dit boek. Markeer een hadith met een ster tijdens het lezen.', 'hadith.favourite.toggle': 'Deze hadith favoriet maken', 'hadith.partial.note': 'gedeeltelijke editie (hoofdstukken 8–30 nog niet beschikbaar)', 'hadith.arabic.only.note': 'Alleen Arabisch — er is nog geen officiële vertaling van dit boek.', 'hadith.search.word.placeholder': 'Zoek een woord of hadithnummer (bijv. miswak)', 'quran.search.word.placeholder': 'Zoek een woord, soera of vers (bijv. genade, 2:255)', 'book.search.searching': 'Zoeken in het hele boek…', 'book.search.results': 'resultaten', 'book.search.showing.first': 'eerste getoond:', 'book.search.none': 'Geen resultaten voor',
    'book.form.flat': 'Boek plat leggen', 'book.form.standing': 'Boek rechtop zetten', 'book.form.original': 'Origineel boek', 'book.colour': 'Boekkleur', 'book.colour.custom': 'Kies een kleur',
    'calendar.shape.front': 'Kalender vooraanzicht', 'calendar.shape.left-wall': 'Kalender aan linker muur', 'calendar.shape.right-wall': 'Kalender aan rechter muur', 'calendar.colour': 'Kalenderkleur', 'calendar.colour.custom': 'Kies een kleur',
    'clock.round': 'Ronde klok', 'clock.format.square-text': 'Vierkante klok met tekst', 'clock.format.round-analog': 'Ronde analoge klok', 'clock.format.round-digital': 'Ronde digitale klok', 'clock.format.square-digital': 'Vierkante digitale klok', 'clock.format.round': 'Ronde klok', 'clock.format.digital': 'Digitale wekker', 'clock.format.pocket': 'Zakhorloge', 'clock.format.wrist': 'Polshorloge', 'clock.format.alarm': 'Wekker', 'clock.format.grandfather': 'Staande klok', 'clock.format.cuckoo': 'Koekoeksklok', 'clock.format.hourglass': 'Gebeds-zandloper', 'clock.colour.rim': 'Randkleur (rond de wijzerplaat)', 'clock.colour.original': 'Originele randkleur', 'clock.face.dark': 'Donkere wijzerplaat', 'clock.colour.body': 'Structuurkleur (kast / band / behuizing)', 'clock.colour.accent': 'Kleur tikkende delen (slinger / gewichten / ketting)', 'clock.colour.digits': 'Cijferkleur', 'clock.colour.originalExtra': 'Originele kleur', 'clock.material': 'Materiaal (alleen structuur)', 'clock.material.none': 'Geen materiaal', 'clock.material.leather': 'Leer', 'clock.material.wood': 'Hout', 'clock.material.stone': 'Steen', 'clock.material.bricks': 'Baksteen', 'clock.material.solid': 'Effen', 'clock.material.shiny': 'Glanzend', 'clock.material.glass': 'Glas', 'clock.square': 'Vierkante klok', 'clock.colour': 'Klokkleur',
    'clock.colour.black': 'Zwart', 'clock.colour.transparent': 'Transparant', 'clock.colour.white': 'Wit', 'clock.colour.gold': 'Goud',
    'filter.all': 'Alle', 'filter.favourites': 'Favorieten', 'filter.cantchoose': 'Kan niet kiezen', 'filter.favourites.empty': 'Nog geen favoriete kamers — tik op de ster bij een kamer.', 'filter.chilling': 'Ontspannen', 'filter.sports': 'Sport',
    'sound.cooking': 'Koken', 'sound.dishes': 'Afwassen', 'sound.match': 'Wedstrijd', 'sound.people': 'Mensenstemmen', 'sound.mumbling': 'Familiestemmen', 'sound.traffic': 'Verkeer', 'sound.basketball': 'Basketbalwedstrijd', 'sound.tennis': 'Tenniswedstrijd', 'sound.badminton': 'Badmintonhal', 'sound.lake': 'Meerwater',
    'sound.american-football': 'American football', 'sound.archery': 'Boogschieten', 'sound.bowling': 'Bowlen', 'sound.boxing': 'Boksen', 'sound.chess': 'Schaakstukken', 'sound.cycling': 'Fietsen', 'sound.fishing': 'Vismolen', 'sound.golf': 'Golfslagen', 'sound.weights': 'Gewichten', 'sound.ice-hockey': 'IJshockey', 'sound.skateboard': 'Skateboard', 'sound.skiing': 'Skiën', 'sound.surf': 'Surfgolven', 'sound.swimming': 'Zwembad', 'sound.table-tennis': 'Tafeltennis', 'sound.volleyball': 'Volleybal',
    'sound.bus-cozy': 'Gezellige bus', 'sound.bus-noisy': 'Luidruchtige bus', 'sound.plane-cabin': 'Vliegtuigcabine', 'sound.plane-flying': 'Vliegend vliegtuig', 'sound.plane-quiet': 'Rustig vliegtuig', 'sound.tram-cozy': 'Gezellige tram', 'sound.tram-full': 'Volle tram', 'sound.tram-silent': 'Stille tram', 'sound.train-empty': 'Lege trein', 'sound.train-cozy': 'Gezellige trein',
    'sound.boat-cozy': 'Gezellige boot', 'sound.boat-sailing': 'Zeilboot', 'sound.boat-pirate': 'Piratenschip', 'sound.boat-cruise': 'Cruiselounge', 'sound.car-driving': 'Rijdende auto', 'sound.car-redlight': 'Rood licht', 'sound.car-riding': 'Autorit',
    'alive.title': 'Dieren',
    'alive.bees': 'Bijen', 'alive.big-cat': 'Grote kat', 'alive.birds': 'Vogels', 'alive.cats': 'Katten',
    'alive.chickens': 'Kippen', 'alive.cockatiels': 'Valkparkieten', 'alive.cows': 'Koeien',
    'alive.crickets': 'Krekels', 'alive.crows': 'Kraaien', 'alive.dogs': 'Honden', 'alive.dolphins': 'Dolfijnen',
    'alive.fish': 'Vissen', 'alive.goats': 'Geiten', 'alive.hen': 'Hen', 'alive.horses': 'Paarden',
    'alive.humans': 'Mensen', 'alive.hyenas': 'Hyena\'s', 'alive.monkey': 'Aap', 'alive.mosquitoes': 'Muggen', 'alive.owl': 'Uil', 'alive.budgies': 'Parkieten',
    'alive.sheep': 'Schapen', 'alive.snakes': 'Slangen', 'alive.toad': 'Pad',
    'alive.whales': 'Walvissen', 'alive.wolves': 'Wolven',
    'filter.mechanics': 'Mechanica', 'filter.transport': 'Vervoer', 'filter.outside': 'Buiten', 'filter.cities': 'Steden',
    'filter.worlds': 'Werelden', 'filter.fantasy': 'Fantasie', 'filter.games': 'Games', 'room.game-room.name': 'Gamekamer', "common.close": "Sluiten", "game.play": "Spelen", "game.title": "Gamekamer", "game.store": "winkel", "game.records": "records", "game.gallery": "galerij", "game.gallery.locked": "Vergrendelde video", "game.pts": "ptn", "game.window": "Game", "game.shop.free": "Gratis", "game.shop.page": "Pagina", "game.shop.prev": "Vorige pagina", "game.shop.next": "Volgende pagina", "game.shop.books-styles": "Koop alle boeken", "game.shop.clocks-styles": "Koop alle klokken", "game.shop.mats-styles": "Koop alle gebedsmatten", "game.shop.headphones-styles": "Koop alle koptelefoons", "game.shop.dhikr-styles": "Koop alle dhikr-items", "game.shop.calendars-styles": "Koop alle kalenders", "game.shop.books-patterns": "Koop alle boekpatronen en kleuren", "game.shop.headphones-patterns": "Koop alle koptelefoonpatronen en kleuren", "game.shop.dhikr-patterns": "Koop alle dhikr-patronen en kleuren", "game.shop.mats-patterns": "Koop alle gebedsmatpatronen en kleuren", "game.shop.clocks-patterns": "Koop alle klokpatronen en kleuren", "game.shop.calendars-patterns": "Koop alle kalenderpatronen en kleuren", "game.records.choose": "Kies het land dat je vertegenwoordigt", "game.records.players": "spelers", "game.records.change": "Land wijzigen", "game.records.country.ingushetia": "Ingoesjetië", "game.records.country.chechnya": "Tsjetsjenië", "game.records.country.dagestan": "Dagestan", "game.locked": "Vergrendeld — koop het in de winkel van de gamekamer", 'filter.fantasy.empty': 'Fantasiekamers komen binnenkort — geïnspireerd door films, tekenfilms, series en anime.', 'filter.search.rooms': 'Zoek kamers...', "game.sirat.name": "Sirat", "game.sirat.how": "Tik met je vinger of druk op spatie om te springen, vermijd de pinnen en steek de brug veilig over.", "game.sirat.start": "Tik, klik of druk op Spatie om te starten", "game.sirat.pause": "Pauzeren", "game.sirat.resume": "Hervatten", "game.sirat.restart": "Opnieuw", "game.sirat.paused": "Gepauzeerd", "game.sirat.checkpoint": "Checkpoint", "game.sirat.best": "Beste", "game.sirat.dead": "De bal raakte een pin!", "game.sirat.dhikr.total": "Totaal dhikr-punten", "game.sirat.dhikr.need": "Je hebt nodig", "game.sirat.use.checkpoint": "Gebruik voor checkpoint", "game.sirat.main.page": "Naar hoofdpagina", "game.sirat.keys": "Spatie / tik: springen · Ctrl: pauze · R: opnieuw vanaf 0", "game.sirat.video": "Checkpoint 100-video", "game.mode.easy": "makkelijke modus", "game.mode.hard": "moeilijke modus", "game.test.mode": "Testmodus — nog niets telt", "game.sirat.highscore": "Highscore", "game.sirat.hard.how": "Moeilijke modus: dubbele snelheid. Tik nogmaals in de lucht voor een dubbele sprong, ook over pinnen in de lucht.", "game.scales.name": "Weegschaal", "game.scales.how": "Beweeg de mand met je muis/vingers. Vang de toegestane dingen en vermijd het haram", "game.scales.hard.how": "Moeilijke modus: begint op de snelheid van makkelijk checkpoint 50, punten beginnen toch op 0, en het wordt alleen sneller.", "game.scales.play": "Spelen", "game.scales.bad": "Slecht", "game.scales.dead": "Je ving 10 slechte voorwerpen!", "game.scales.win": "Checkpoint 100 bereikt!", "game.scales.continue": "Doorgaan", "game.scales.video": "Checkpoint 100-video", "game.scales.keys": "Muis / vinger: mand bewegen · Ctrl: pauze · R: opnieuw vanaf 0", "game.grave.name": "Graf", "game.grave.how": "Beantwoord elke vraag juist. Eén fout of geen tijd meer beëindigt de run.", "game.grave.ok": "OK", "game.grave.time": "Resterende tijd", "game.grave.dead.wrong": "Fout antwoord!", "game.grave.dead.time": "De tijd is om!", "game.grave.win": "Checkpoint 100 bereikt!", "game.grave.video": "Checkpoint 100-video", "game.grave.end": "Spel beëindigen", "game.grave.keys": "Ctrl: pauze · R: opnieuw", "game.heart.name": "Karakter", "game.heart.how": "Beweeg met Q/A en D, mik met de muis en klik om op de zwarte vlekken te schieten. Laat ze je hart niet raken.", "game.heart.dead": "Een zwarte vlek raakte je hart!", "game.heart.win": "Checkpoint 100 bereikt!", "game.heart.wave": "Golf", "game.heart.keys": "Q/A: links · D: rechts · Muis: mikken, klik: schieten · Ctrl: pauze · R: opnieuw vanaf 0", "game.heart.video": "Checkpoint 100-video", "game.knowledge.name": "Afleiding", "game.knowledge.how": "Beweeg het boek met W/Z, A/Q, S en D. Verzamel alle munten, eet een Arabische letter om 5 seconden kracht te krijgen en eet dan de telefoon, controller, koptelefoon en muis. Laat ze je niet vangen.", "game.knowledge.dead": "Een voorwerp ving het boek!", "game.knowledge.win": "Level voltooid!", "game.knowledge.keys": "W/Z: omhoog · A/Q: links · S: omlaag · D: rechts · Ctrl: pauze · R: opnieuw vanaf 0", "game.knowledge.video": "Checkpoint 100-video", "game.grave.q1": "Hoe vaak per dag moet je de verplichte gebeden (fard) bidden?", "game.grave.q1.a1": "2 keer", "game.grave.q1.a2": "5 keer", "game.grave.q1.a3": "11 keer", "game.grave.q1.a4": "8 keer", "game.grave.q1.why": "De vijf dagelijkse fard-gebeden zijn Fajr, Dhuhr, Asr, Maghrib en Isha.", "game.grave.q2": "Wanneer bid je het Witr-gebed?", "game.grave.q2.a1": "Altijd na Isha tot Fajr", "game.grave.q2.a2": "Altijd overdag", "game.grave.q2.a3": "Alleen na Fajr", "game.grave.q2.a4": "Tijdens de witte dagen", "game.grave.q2.why": "Witr wordt ’s nachts gebeden, na Isha en vóór Fajr.", "game.grave.q3": "Wat zeggen we vóór het eten of drinken?", "game.grave.q3.a1": "Alhamdulillah", "game.grave.q3.a2": "Subhan'Allah", "game.grave.q3.a3": "Bismillah", "game.grave.q3.a4": "Astaghfirullah", "game.grave.q3.why": "We beginnen met Bismillah, in de naam van Allah, vóór het eten of drinken.", "game.grave.q4": "Wat lezen we om ons tegen de djinn te beschermen?", "game.grave.q4.a1": "Al-Kahf", "game.grave.q4.a2": "Al-Fatiha", "game.grave.q4.a3": "Ayat-ul Kursi", "game.grave.q4.a4": "De laatste 3 soera’s van de Koran", "game.grave.q4.why": "Ayat-ul Kursi wordt gelezen als bescherming; wie het ’s nachts leest, krijgt een bewaker van Allah tot de ochtend.", "game.grave.q5": "Wat lezen we als bescherming tegen de beproevingen van de Dajjal?", "game.grave.q5.a1": "Al-Kahf", "game.grave.q5.a2": "Al-Baqarah", "game.grave.q5.a3": "Yasin", "game.grave.q5.a4": "De laatste 3 soera’s van de Koran", "game.grave.q5.why": "De eerste en/of laatste 10 verzen van soera Al-Kahf lezen en memoriseren beschermt tegen de beproevingen van de Dajjal.", "game.grave.q6": "Wat doet oprechte Istighfar?", "game.grave.q6.a1": "Het verwijdert je zonden", "game.grave.q6.a2": "Het beschermt je tegen kwaad", "game.grave.q6.a3": "Het geeft je goede daden en zegeningen", "game.grave.q6.a4": "Allemaal", "game.grave.q6.why": "Oprechte istighfar brengt vergeving, bescherming, goede daden en zegeningen.", "game.grave.q7": "Hoe vaak moet een moslim in zijn leven de Hadj doen?", "game.grave.q7.a1": "Minstens 5 keer", "game.grave.q7.a2": "Elk jaar", "game.grave.q7.a3": "Meer dan 2", "game.grave.q7.a4": "Minstens één keer (als je ertoe in staat bent)", "game.grave.q7.why": "De Hadj is één keer in het leven verplicht voor wie de reis kan maken.", "game.grave.q8": "Welke zonden/daden brengen je uit de islam?", "game.grave.q8.a1": "Shirk", "game.grave.q8.a2": "Zelfmoord", "game.grave.q8.a3": "Het gebed verlaten", "game.grave.q8.a4": "Allemaal", "game.grave.q8.why": "Shirk, zelfmoord en het gebed verlaten behoren allemaal tot de ernstigste zaken die iemand uit de islam brengen.", "game.grave.q9": "Welke zonden zijn absoluut onvergeeflijk, zelfs na oprechte Istighfar?", "game.grave.q9.a1": "Riba", "game.grave.q9.a2": "Zina", "game.grave.q9.a3": "Moord", "game.grave.q9.a4": "Geen enkele", "game.grave.q9.why": "Geen enkele: met oprechte istighfar en tawbah vergeeft Allah zonden, wanhoop dus nooit aan Zijn genade.", "game.grave.q10": "Welke Heer dien je?", "game.grave.q10.a1": "Allah", "game.grave.q10.why": "Allah alleen is onze Heer, en Hij alleen is aanbidding waard.",
    'region.all': 'Alle regio\'s', 'region.europe': 'Europa', 'region.asia': 'Azië',
    'region.africa': 'Afrika', 'region.americas.oceania': 'Amerika & Oceanië',
    // Navigation & General
    'app.title': 'Islamitische Lofi Kamers',
    'nav.rooms': 'Kamers',
    'nav.quran': 'Koran',
    'nav.help': 'Help',
    'language.selector': 'Taal',

    // Main page content
    'main.subtitle': 'Kies uw vredige toevluchtsoord voor Koran lezen en reflectie. Elke kamer biedt zijn eigen unieke sfeer en geluiden.',
    'main.message': 'Assalamu Aleykum Waramatullahi Wabarakatuh, lieve broeders en zusters, ik heb niet veel kennis van het maken van websites en ik heb ook niet het nodige geld om in mijn plannen te investeren. Dus ik zou graag jullie hulp willen als jullie het concept bevalt dat jullie voor jullie zien. Ik weet niet hoe dit moet werken, maar mijn intenties zijn om meer moslims aan te trekken die gewoon kunnen ontspannen en luisteren, studeren of de Koran lezen in een lofi stijl voor de meer kalme mensen. Voor mensen die van natuur, kennis en gemoedrust houden. Dus voel je vrij om mij te helpen of mijn site ten volle te gebruiken, moge Allah het gemakkelijk maken voor jullie allemaal en moge Allah jullie allemaal belonen desondanks.',
    'main.verse': '"En Hij is degene die regen van de hemel doet neerdalen, en Wij brengen daardoor alle soorten vegetatie voort."',
    'main.verse.reference': '- Koran 6:99',
    'main.enter.room': 'Kamer Betreden',

    // Room names and descriptions

    // Room interface
    'room.back': 'Terug naar Kamers',
    'info.view': 'Info tonen', 'info.all.volume': 'Alle volume', 'info.favourite': 'Favoriet', 'info.dark': 'Donkere modus', 'info.back': 'Druk Shift — hoofdpagina', 'info.fullscreen': 'Druk Escape — volledig scherm', 'info.adhaan': 'Adhaan', 'info.quran': "Qur'an",
    'room.fullscreen': 'Volledig scherm',
    'room.exit.fullscreen': 'Volledig scherm verlaten',
    'room.quran.click': 'Klik op de Koran om te beginnen met lezen',
    'room.audio.warning': '⚠️ Audiobestanden niet inbegrepen - voeg uw eigen toe aan /public/sounds/',

    // Quran Reader
    'quran.title': 'Edele Koran',
    'quran.select.surah': 'Selecteer Soera',
    'quran.audio.player': 'Audiospeler',
    'quran.settings': 'Recitatie Instellingen',
    'quran.speed': 'Snelheid',
    'quran.repeat.word': 'Herhaal elk woord',
    'quran.repeat.verse': 'Herhaal elke vers',
    'quran.repeat.surah': 'Herhaal hele soera',
    'quran.display': 'Weergave Opties',
    'quran.show.transliteration': 'Toon Transliteratie',
    'quran.show.translation': 'Toon Vertaling',
    'quran.audio.warning': '⚠️ Audiobestanden niet inbegrepen',
    'quran.word.click': '💡 Klik op elk woord om het te herhalen',
    'quran.audio.path': 'Voeg audiobestanden toe aan: /public/quran-audio/basit/[surah]/[verse].mp3',

    // Quran verses (Al-Fatihah)
    'quran.1.1.transliteration': 'Bismillahi r-rahmani r-raheem',
    'quran.1.1.translation': 'In de naam van Allah, de Barmhartige, de Genadevolle.',
    'quran.1.2.transliteration': 'Alhamdu lillahi rabbi l-\'alameen',
    'quran.1.2.translation': 'Alle lof is voor Allah, Heer der werelden.',
    'quran.1.3.transliteration': 'Ar-rahmani r-raheem',
    'quran.1.3.translation': 'De Barmhartige, de Genadevolle.',
    'quran.1.4.transliteration': 'Maliki yawmi d-deen',
    'quran.1.4.translation': 'Beeerser van de Dag des Oordeels.',
    'quran.1.5.transliteration': 'Iyyaka na\'budu wa iyyaka nasta\'een',
    'quran.1.5.translation': 'U alleen aanbidden wij en U alleen vragen wij om hulp.',
    'quran.1.6.transliteration': 'Ihdina s-sirata l-mustaqeem',
    'quran.1.6.translation': 'Leid ons op het rechte pad.',
    'quran.1.7.transliteration': 'Sirata l-ladheena an\'amta \'alayhim ghayri l-maghdoobi \'alayhim wa la d-dalleen',
    'quran.1.7.translation': 'Het pad van degenen die U genade hebt geschonken, niet van degenen die Uw toorn hebben opgewekt, noch van de dwalenden.',

    // Theme selector
    'theme.title': 'Kies Uw Thema',
    'theme.subtitle': 'Selecteer een thema dat past bij uw stemming en de gewenste sfeer',
    'theme.current': 'Huidige thema',
    'theme.default': 'Standaard',
    'theme.spring': 'Lente',
    'theme.summer': 'Zomer',
    'theme.autumn': 'Herfst',
    'theme.winter': 'Winter',
    'theme.day': 'Dag cyclus',
    'theme.night': 'Nacht cyclus',
    'theme.rainy': 'Regenachtige dagen',

    // Help section
    'help.title': 'Help Mij',
    'help.subtitle': 'Steun dit project en help mij het te verbeteren',
    'help.money': 'Met Geld',
    'help.knowledge': 'Met Kennis',
    'help.donation.title': 'Steun met Donatie',
    'help.donation.subtitle': 'Kies een bedrag om de ontwikkeling van dit project te steunen',
    'help.contact.title': 'Contact Opnemen',
    'help.contact.subtitle': 'Deel uw kennis, ideeën of feedback',

    // Ahadith
    'hadith.1.text': 'De gelovige is niet degene die zich verzadigt terwijl zijn buur hongerig gaat.',
    'hadith.1.source': 'Al-Bukhari',
    'hadith.2.text': 'Niemand van jullie gelooft totdat hij voor zijn broeder liefheeft wat hij voor zichzelf liefheeft.',
    'hadith.2.source': 'Al-Bukhari',
    'hadith.3.text': 'De beste mensen zijn degenen die anderen ten goede komen.',
    'hadith.3.source': 'Al-Bukhari',
    'hadith.4.text': 'Wie gelooft in Allah en de Laatste Dag moet goed spreken of zwijgen.',
    'hadith.4.source': 'Al-Bukhari',
    'hadith.5.text': 'De wereld is groen en mooi, en Allah heeft jullie tot Zijn rentmeesters erover aangesteld.',
    'hadith.5.source': 'Muslim',
    'hadith.6.text': 'Een goed woord is liefdadigheid.',
    'hadith.6.source': 'Al-Bukhari',
    'hadith.7.text': 'De sterke persoon is niet degene die iemand anders kan neerhalen. De sterke persoon is degene die zichzelf kan beheersen wanneer hij boos is.',
    'hadith.7.source': 'Al-Bukhari',
    'hadith.8.text': 'Wie geen barmhartigheid toont aan mensen, aan hem zal Allah geen barmhartigheid tonen.',
    'hadith.8.source': 'Al-Bukhari',
    'hadith.9.text': 'De beste liefdadigheid is die gegeven wordt wanneer men weinig heeft.',
    'hadith.9.source': 'Al-Bukhari',
    'hadith.10.text': 'Vriendelijkheid is een teken van geloof, en wie niet vriendelijk is heeft geen geloof.',
    'hadith.10.source': 'Muslim',

    // Clicker Game
    'clicker.title': 'Clicker Arcade',
    'clicker.instruction': 'Klik op het cadeaupakket om het te openen!',
    'clicker.dhikr.reminder': 'Vergeet nooit dhikr te doen',
    'clicker.clicks.remaining': 'Kliks resterend',
    'clicker.clicked.times': 'Je hebt {count} keer geklikt!',
    'clicker.gift.opened': 'Cadeau Geopend!',
    'clicker.open.another': 'Open Een Ander Cadeau',

    // Recitation Controls
    'recitation.start': 'Start Koran Recitatie',
    'recitation.start.fatihah': 'Start Al-Fatihah',
    'recitation.surah.verse': 'Soera {surah}, Vers {verse}',
    'recitation.audio.warning': '⚠️ Audiobestanden niet inbegrepen - voeg toe aan /public/quran-audio/',

    // Navigation
    'navigation.back': 'Terug',
  },
  fr: {
    'clock.adhan.choose': 'Adhan (appel à la prière)', 'clock.alarm': 'Alarme', 'clock.movement': 'Mouvement', 'clock.options': 'Options de l’horloge', 'clock.test': 'Test', 'clock.test.hint': 'Voyez comment l’horloge bouge à l’heure de la prière', 'clock.test.stop': 'Arrêter le test', 'clock.adhan.madinah': 'Médine (Mosquée du Prophète)', 'clock.adhan.beautiful': 'Bel adhan', 'dhikr.art.tally': 'Compteur', 'dhikr.art.count': 'Compter', 'dhikr.art.reset': 'Réinitialiser', 'dhikr.art.led': 'LED', 'component.bukhari.tooltip': 'Sahih al-Bukhari', 'component.calendar.tooltip': 'Calendrier islamique', 'component.muslim.tooltip': 'Sahih Muslim', 'component.sound.tooltip': 'Réglages du son', 'controls.prayer.times': 'Heures de prière', 'sound.controls': 'Réglages du son', 'mat.pattern.squiggle-a': 'Gribouillis', 'mat.pattern.big-dots': 'Gros points', 'mat.pattern.waves-a': 'Vagues', 'mat.pattern.polka': 'Pois', 'mat.pattern.grid-a': 'Grille', 'mat.pattern.diagonal-a': 'Rayures diagonales', 'mat.pattern.donuts': 'Anneaux', 'mat.pattern.contour-a': 'Lignes de contour', 'mat.pattern.chevron-a': 'Chevron', 'mat.pattern.wavy-bands': 'Bandes ondulées', 'mat.pattern.diamond-sparkle': 'Losanges', 'mat.pattern.striped-checker': 'Damier rayé', 'mat.pattern.contour-b': 'Lignes fluides', 'mat.pattern.dot-gradient': 'Dégradé de points', 'mat.pattern.plus-grid': 'Signes plus', 'mat.pattern.circles-star': 'Cercles', 'mat.pattern.diamond-rows': 'Rangées de losanges', 'mat.pattern.chevron-b': 'Chevron fin', 'mat.pattern.fine-grid': 'Grille fine', 'mat.pattern.waves-b': 'Vagues fines', 'mat.pattern.sunburst': 'Rayons de soleil', 'mat.pattern.diagonal-b': 'Rayures diagonales fines', 'mat.pattern.squiggle-b': 'Gribouillis courbes', 'mat.pattern.checkerboard': 'Damier', 'mat.pattern.square-dots': 'Carrés', 'mat.pattern.lattice': 'Treillis', 'mat.pattern.large-grid': 'Grande grille', 'mat.pattern.contour-c': 'Lignes ondulées', 'mat.pattern.cross-lattice': 'Treillis croisé', 'mat.pattern.rect.classic': 'Mihrab classique', 'mat.pattern.rect.circles': 'Bordure cercles', 'mat.pattern.rect.vine': 'Bordure vigne', 'mat.pattern.rect.triangles': 'Bordure triangles', 'mat.pattern.rect.floral': 'Bordure florale', 'mat.pattern.rect.diamonds': 'Bordure losanges', 'mat.pattern.rect.dots': 'Bordure points', 'mat.pattern.rect.stars': 'Bordure étoiles', 'mat.pattern.rect.stripes': 'Bordure rayée', 'mat.pattern.rect.checker': 'Bordure damier', 'mat.pattern.rect.lattice': 'Bordure treillis', 'mat.pattern.rect.plain': 'Uni', 'mat.pattern.arch.classic': 'Matelassé', 'mat.pattern.arch.triangles': 'Treillis triangles', 'mat.pattern.arch.floral': 'Arche florale', 'mat.pattern.arch.stars': 'Étoiles', 'mat.pattern.arch.crescent': 'Croissant', 'mat.pattern.arch.diamonds': 'Losanges', 'mat.pattern.arch.medallion': 'Médaillon', 'mat.pattern.arch.vine': 'Arche vigne', 'mat.pattern.arch.dots': 'Points', 'mat.pattern.arch.mosque': 'Mosquée', 'mat.pattern.arch.geometric': 'Géométrique', 'mat.pattern.arch.plain': 'Uni',
    'book.text.size': 'Taille du texte', 'book.ui.size': 'Taille de l\'interface', 'sound.ambience.volume': 'Volume d\'ambiance (tous les sons)',
    'room.chechnya.name': 'Tchétchénie', 'room.dagestan.name': 'Daghestan', 'room.egypt.name': 'Égypte', 'room.georgia.name': 'Géorgie', 'room.ingushetia.name': 'Ingouchie',
    'widget.resize': 'Glisser le coin pour redimensionner',
    'widget.rotate': 'Glisser pour pivoter, double-clic pour réinitialiser', 'widget.settings': 'Réglages de l’icône', 'widget.example': 'Exemple', 'widget.copyAll': 'Copier le style dans toutes les pièces', 'widget.addPreset': 'Ajouter aux préréglages', 'widget.presets': 'Préréglages', 'widget.preset': 'Préréglage', 'widget.addToRoom': 'Ajouter à cette pièce', 'widget.copiedAll': 'Copié dans toutes les pièces', 'widget.presetAdded': 'Préréglage enregistré', 'widget.presetApplied': 'Préréglage ajouté à cette pièce', 'widget.deletePreset': 'Supprimer le préréglage', 'widget.addNewPreset': 'Ajouter un nouveau préréglage', 'widget.presetDeleted': 'Préréglage supprimé', 'dhikr.colour.feather': 'Couleur des plumes / fils / gland', 'widget.section.patterns': 'Motifs', 'widget.section.colors': 'Couleurs', 'widget.section.styles': 'Styles / formes', 'widget.perspective': 'Perspective', 'widget.perspective.depth': 'Profondeur', 'widget.perspective.hint': 'Glissez la poignée en bas à gauche de l’icône : le premier mouvement décide — de côté seulement le point de vue, haut/bas seulement la profondeur.', 'widget.perspective.drag': 'Glisser pour la perspective : de côté pour le point de vue, haut/bas pour la profondeur', 'widget.pattern.none': 'Sans motif', 'widget.pattern.dots': 'Points', 'widget.pattern.grid': 'Grille', 'widget.pattern.diagonal': 'Rayures diagonales', 'widget.pattern.diamonds': 'Losanges', 'widget.pattern.waves': 'Vagues', 'widget.pattern.rings': 'Anneaux', 'widget.pattern.sparkle': 'Paillettes', 'dhikr.pattern.plain': 'Uni', 'dhikr.pattern.wood': 'Bois', 'dhikr.pattern.marble': 'Marbre', 'dhikr.pattern.dots': 'Points', 'dhikr.pattern.stripes': 'Rayures', 'dhikr.pattern.sparkle': 'Paillettes', 'dhikr.pose': 'Pose des perles', 'dhikr.pose.draped': 'Boucle drapée', 'dhikr.pose.hanging': 'Boucle suspendue', 'dhikr.pose.lying': 'À plat', 'dhikr.pose.hint': 'Glissez chaque perle et chaque partie de la queue dans l’exemple ; les fils et le gland pendent et se courbent comme un vrai cordon, et tout reste où vous le laissez.', 'dhikr.pose.ball': 'Glisser cette perle', 'dhikr.pose.tail': 'Glisser cette partie de la queue', 'dhikr.material': 'Style des perles', 'dhikr.material.shiny': 'Brillantes', 'dhikr.material.woody': 'Bois', 'dhikr.material.marble': 'Marbre', 'dhikr.material.stone': 'Pierre', 'dhikr.material.combo': 'Petites + grandes turquoise tonneau', 'dhikr.extras': 'Extras de la queue', 'dhikr.extras.feather': 'Plumes + perles', 'dhikr.extras.strings': 'Fils', 'dhikr.extras.balls': 'Perles seulement', 'dhikr.extras.feather-no-balls': 'Plumes sans perles', 'dhikr.extras.tassel': 'Long gland à fils', 'dhikr.extras.none': 'Aucun', 'dhikr.colour.balls': 'Couleur des perles', 'dhikr.colour.extras': 'Couleur des extras', 'dhikr.holder': 'Support des plumes', 'dhikr.holder.gold': 'Or', 'dhikr.holder.silver': 'Argent', 'dhikr.digital.style': 'Style du compteur digital', 'dhikr.digital.diamond': 'Diamants et perles', 'dhikr.digital.colour-buttons': 'Boutons couleur, noir dedans', 'dhikr.digital.same-colour': 'Une couleur, bracelet', 'dhikr.digital.phone': 'Compteur téléphone', 'dhikr.digital.ring': 'Bague avec compteur', 'dhikr.digital.ring-plain': 'Bague simple sans compteur', 'dhikr.digital.handheld': 'Manuel avec gland', 'dhikr.colour.body': 'Couleur du boîtier', 'dhikr.colour.buttons': 'Couleur boutons / extras', 'dhikr.colour.phone': 'Couleur du téléphone', 'dhikr.colour.interface': 'Couleur de l’interface', 'dhikr.colour.ring': 'Couleur de la bague', 'dhikr.colour.tassel': 'Couleur du gland', 'book.form.name.original': 'Original', 'book.form.name.flat': 'À plat', 'book.form.name.standing': 'Debout',
    'mat.design.ornate': 'Tapis de prière orné', 'mat.design.quilted': 'Tapis de prière matelassé', 'mat.design.rolled': 'Tapis de prière roulé', 'mat.perspective': 'Perspective au sol', 'mat.perspective.depth': 'Profondeur', 'mat.perspective.hint': 'Glissez la poignée en bas à gauche du tapis : le premier mouvement décide — de côté seulement le point de vue, haut/bas seulement la profondeur.', 'mat.perspective.drag': 'Glisser pour la perspective : de côté pour le point de vue, haut/bas pour la profondeur', 'mat.pov.above': 'Du dessus', 'mat.pov.behind': 'De derrière', 'mat.pov.left': 'Du côté gauche', 'mat.pov.right': 'Du côté droit', 'mat.colour': 'Couleur du tapis de prière', 'mat.colour.mat': 'Couleur du tapis', 'mat.colour.pattern': 'Couleur du motif', 'mat.pattern': 'Motif du tapis de prière', 'mat.pattern.flowers': 'Fleurs', 'mat.pattern.none': 'Sans motif',
    'dhikr.tooltip': 'Compteur de dhikr', 'sound.design.headphones': 'Casque audio', 'sound.design.earbuds': 'Écouteurs sans fil', 'sound.design.sport': 'Écouteurs de sport', 'sound.design.speaker': 'Enceinte Bluetooth', 'sound.design.studio': 'Enceinte de studio', 'sound.design.party': 'Enceinte de soirée', 'sound.design.wired': 'Écouteurs filaires', 'sound.colour': "Couleur de l'icône son", 'dhikr.title': 'Compteur de dhikr', 'dhikr.design.beads': 'Chapelet vert', 'dhikr.design.stone': 'Chapelet en pierre', 'dhikr.design.digital': 'Compteur digital', 'dhikr.colour': 'Couleur du compteur de dhikr', 'dhikr.count': 'Compter', 'dhikr.reset': 'Réinitialiser', 'dhikr.record': 'Record', 'dhikr.examples': 'Exemples', 'dhikr.examples.title': 'Rappel de dhikr', 'dhikr.close': 'Fermer', 'controls.dhikr': 'Compteur de dhikr', 'dhikr.example.1': 'Gloire à Allah.', 'dhikr.example.2': 'Louange à Allah.', 'dhikr.example.3': 'Il n\'y a de dieu qu\'Allah.', 'dhikr.example.4': 'Allah est le plus Grand.', 'dhikr.example.5': 'Je demande pardon à Allah.', 'dhikr.example.6': 'Il n\'y a de force ni de puissance qu\'en Allah.', 'dhikr.example.7': 'Gloire et louange à Allah.', 'dhikr.example.8': 'Gloire à Allah, le Très Grand.', 'dhikr.examples.verse': '"Certes, c\'est dans le rappel d\'Allah que les cœurs trouvent le repos" [ar-Ra\'d 13:28]',
    'controls.nasai': 'Sunan an-Nasa\'i', 'controls.abudawud': 'Sunan Abi Dawud', 'controls.tirmidhi': 'Jami at-Tirmidhi', 'controls.ibnmajah': 'Sunan Ibn Majah', 'controls.malik': 'Muwatta Malik', 'controls.ahmed': 'Musnad Ahmad', 'controls.darimi': 'Sunan ad-Darimi', 'hadith.topics.count': 'hadiths', 'hadith.search.number': 'Aller au hadith n°', 'hadith.go': 'Aller', 'hadith.go.back': 'Retour', 'quran.topics.count': 'sourates', 'quran.search.placeholder': 'Numéro ou nom de sourate (ex. 2, Al-Baqarah, 2:255)', 'quran.favourites': 'Versets favoris', 'quran.favourites.empty': 'Aucun verset favori. Marquez un verset d\'une étoile pendant la lecture.', 'quran.favourite.toggle': 'Mettre ce verset en favori', 'quran.verses.count': 'versets', 'hadith.to': 'à', 'hadith.favourites': 'Hadiths favoris', 'hadith.favourites.empty': 'Aucun favori dans ce livre. Marquez un hadith d\'une étoile pendant la lecture.', 'hadith.favourite.toggle': 'Mettre ce hadith en favori', 'hadith.partial.note': 'édition partielle (chapitres 8–30 pas encore disponibles)', 'hadith.arabic.only.note': 'Arabe uniquement — aucune traduction officielle de ce livre n\'est encore disponible.', 'hadith.search.word.placeholder': 'Mot ou numéro de hadith (ex. siwak)', 'quran.search.word.placeholder': 'Mot, sourate ou verset (ex. miséricorde, 2:255)', 'book.search.searching': 'Recherche dans tout le livre…', 'book.search.results': 'résultats', 'book.search.showing.first': 'premiers affichés :', 'book.search.none': 'Aucun résultat pour',
    'book.form.flat': 'Poser le livre à plat', 'book.form.standing': 'Mettre le livre debout', 'book.form.original': 'Livre original', 'book.colour': 'Couleur du livre', 'book.colour.custom': 'Choisir une couleur',
    'calendar.shape.front': 'Calendrier de face', 'calendar.shape.left-wall': 'Calendrier sur le mur gauche', 'calendar.shape.right-wall': 'Calendrier sur le mur droit', 'calendar.colour': 'Couleur du calendrier', 'calendar.colour.custom': 'Choisir une couleur',
    'clock.round': 'Horloge ronde', 'clock.format.square-text': 'Horloge carrée avec texte', 'clock.format.round-analog': 'Horloge ronde analogique', 'clock.format.round-digital': 'Horloge ronde digitale', 'clock.format.square-digital': 'Horloge carrée digitale', 'clock.format.round': 'Horloge ronde', 'clock.format.digital': 'Réveil digital', 'clock.format.pocket': 'Montre de poche', 'clock.format.wrist': 'Montre-bracelet', 'clock.format.alarm': 'Réveil', 'clock.format.grandfather': 'Horloge comtoise', 'clock.format.cuckoo': 'Horloge coucou', 'clock.format.hourglass': 'Sablier de prière', 'clock.colour.rim': 'Couleur du bord (autour du cadran)', 'clock.colour.original': 'Couleur de bord originale', 'clock.face.dark': 'Cadran sombre', 'clock.colour.body': 'Couleur de la structure (boîtier / bracelet)', 'clock.colour.accent': 'Couleur des pièces mobiles (balancier / poids / chaîne)', 'clock.colour.digits': 'Couleur des chiffres', 'clock.colour.originalExtra': 'Couleur originale', 'clock.material': 'Matériau (structure seulement)', 'clock.material.none': 'Aucun matériau', 'clock.material.leather': 'Cuir', 'clock.material.wood': 'Bois', 'clock.material.stone': 'Pierre', 'clock.material.bricks': 'Briques', 'clock.material.solid': 'Uni', 'clock.material.shiny': 'Brillant', 'clock.material.glass': 'Verre', 'clock.square': 'Horloge carrée', 'clock.colour': "Couleur de l'horloge",
    'clock.colour.black': 'Noir', 'clock.colour.transparent': 'Transparent', 'clock.colour.white': 'Blanc', 'clock.colour.gold': 'Or',
    'filter.all': 'Tous', 'filter.favourites': 'Favoris', 'filter.cantchoose': 'Je ne sais pas choisir', 'filter.favourites.empty': 'Aucune salle favorite — touchez l\'étoile sur une salle.', 'filter.chilling': 'Détente', 'filter.sports': 'Sports',
    'sound.cooking': 'Cuisine', 'sound.dishes': 'Vaisselle', 'sound.match': 'Match', 'sound.people': 'Voix de gens', 'sound.mumbling': 'Voix de famille', 'sound.traffic': 'Circulation', 'sound.basketball': 'Match de basket', 'sound.tennis': 'Match de tennis', 'sound.badminton': 'Salle de badminton', 'sound.lake': "Eau du lac",
    'sound.american-football': 'Football américain', 'sound.archery': 'Tir à l\'arc', 'sound.bowling': 'Bowling', 'sound.boxing': 'Boxe', 'sound.chess': 'Pièces d\'échecs', 'sound.cycling': 'Vélo', 'sound.fishing': 'Moulinet de pêche', 'sound.golf': 'Coups de golf', 'sound.weights': 'Poids', 'sound.ice-hockey': 'Hockey sur glace', 'sound.skateboard': 'Skateboard', 'sound.skiing': 'Ski', 'sound.surf': 'Vagues de surf', 'sound.swimming': 'Piscine', 'sound.table-tennis': 'Tennis de table', 'sound.volleyball': 'Volley-ball',
    'sound.bus-cozy': 'Bus cosy', 'sound.bus-noisy': 'Bus bruyant', 'sound.plane-cabin': "Cabine d'avion", 'sound.plane-flying': 'Avion en vol', 'sound.plane-quiet': 'Avion calme', 'sound.tram-cozy': 'Tram cosy', 'sound.tram-full': 'Tram plein', 'sound.tram-silent': 'Tram silencieux', 'sound.train-empty': 'Train vide', 'sound.train-cozy': 'Train cosy',
    'sound.boat-cozy': 'Bateau cosy', 'sound.boat-sailing': 'Voilier', 'sound.boat-pirate': 'Navire pirate', 'sound.boat-cruise': 'Salon de croisière', 'sound.car-driving': 'Voiture en route', 'sound.car-redlight': 'Feu rouge', 'sound.car-riding': 'Trajet en voiture',
    'alive.title': 'Animaux',
    'alive.bees': 'Abeilles', 'alive.big-cat': 'Grand félin', 'alive.birds': 'Oiseaux', 'alive.cats': 'Chats',
    'alive.chickens': 'Poulets', 'alive.cockatiels': 'Calopsittes', 'alive.cows': 'Vaches',
    'alive.crickets': 'Grillons', 'alive.crows': 'Corbeaux', 'alive.dogs': 'Chiens', 'alive.dolphins': 'Dauphins',
    'alive.fish': 'Poissons', 'alive.goats': 'Chèvres', 'alive.hen': 'Poule', 'alive.horses': 'Chevaux',
    'alive.humans': 'Humains', 'alive.hyenas': 'Hyènes', 'alive.monkey': 'Singe', 'alive.mosquitoes': 'Moustiques', 'alive.owl': 'Hibou', 'alive.budgies': 'Perruches',
    'alive.sheep': 'Moutons', 'alive.snakes': 'Serpents', 'alive.toad': 'Crapaud',
    'alive.whales': 'Baleines', 'alive.wolves': 'Loups',
    'filter.mechanics': 'Mécanique', 'filter.transport': 'Transport', 'filter.outside': 'Extérieur', 'filter.cities': 'Villes',
    'filter.worlds': 'Mondes', 'filter.fantasy': 'Fantaisie', 'filter.games': 'Jeux', 'room.game-room.name': 'Salle de jeux', "common.close": "Fermer", "game.play": "Jouer", "game.title": "Salle de jeux", "game.store": "boutique", "game.records": "records", "game.gallery": "galerie", "game.gallery.locked": "Vidéo verrouillée", "game.pts": "pts", "game.window": "Jeu", "game.shop.free": "Gratuit", "game.shop.page": "Page", "game.shop.prev": "Page précédente", "game.shop.next": "Page suivante", "game.shop.books-styles": "Acheter tous les livres", "game.shop.clocks-styles": "Acheter toutes les horloges", "game.shop.mats-styles": "Acheter tous les tapis de prière", "game.shop.headphones-styles": "Acheter tous les casques", "game.shop.dhikr-styles": "Acheter tous les objets de dhikr", "game.shop.calendars-styles": "Acheter tous les calendriers", "game.shop.books-patterns": "Acheter tous les motifs et couleurs des livres", "game.shop.headphones-patterns": "Acheter tous les motifs et couleurs des casques", "game.shop.dhikr-patterns": "Acheter tous les motifs et couleurs du dhikr", "game.shop.mats-patterns": "Acheter tous les motifs et couleurs des tapis", "game.shop.clocks-patterns": "Acheter tous les motifs et couleurs des horloges", "game.shop.calendars-patterns": "Acheter tous les motifs et couleurs des calendriers", "game.records.choose": "Choisissez le pays que vous représentez", "game.records.players": "joueurs", "game.records.change": "Changer de pays", "game.records.country.ingushetia": "Ingouchie", "game.records.country.chechnya": "Tchétchénie", "game.records.country.dagestan": "Daghestan", "game.locked": "Verrouillé — achetez-le dans la boutique de la salle de jeux", 'filter.fantasy.empty': 'Les salles fantastiques arrivent bientôt — inspirées de films, dessins animés, séries et anime.', 'filter.search.rooms': 'Rechercher des salles...', "game.sirat.name": "Sirat", "game.sirat.how": "Touche avec le doigt ou appuie sur Espace pour sauter, évite les épingles et traverse le pont en sécurité.", "game.sirat.start": "Touche, clique ou Espace pour commencer", "game.sirat.pause": "Pause", "game.sirat.resume": "Reprendre", "game.sirat.restart": "Recommencer", "game.sirat.paused": "En pause", "game.sirat.checkpoint": "Point de contrôle", "game.sirat.best": "Record", "game.sirat.dead": "Le ballon a touché une épingle !", "game.sirat.dhikr.total": "Points de dhikr totaux", "game.sirat.dhikr.need": "Il te faut", "game.sirat.use.checkpoint": "Utiliser pour le point", "game.sirat.main.page": "Page principale", "game.sirat.keys": "Espace / toucher : sauter · Ctrl : pause · R : recommencer à 0", "game.sirat.video": "Vidéo du point 100", "game.mode.easy": "mode facile", "game.mode.hard": "mode difficile", "game.test.mode": "Mode test — rien ne compte encore", "game.sirat.highscore": "Meilleur score", "game.sirat.hard.how": "Mode difficile : vitesse doublée. Touche encore en l’air pour un double saut, même par-dessus les épingles en l’air.", "game.scales.name": "Balance", "game.scales.how": "Déplace le panier avec ta souris/tes doigts. Attrape les choses permises et évite le haram", "game.scales.hard.how": "Mode difficile : commence à la vitesse du point 50 du mode facile, les points commencent quand même à 0, et ça ne fait qu’accélérer.", "game.scales.play": "Jouer", "game.scales.bad": "Mauvais", "game.scales.dead": "Tu as attrapé 10 mauvais objets !", "game.scales.win": "Point de contrôle 100 atteint !", "game.scales.continue": "Continuer", "game.scales.video": "Vidéo du point 100", "game.scales.keys": "Souris / doigt : déplacer le panier · Ctrl : pause · R : recommencer à 0", "game.grave.name": "Tombe", "game.grave.how": "Réponds correctement à chaque question. Une erreur ou le temps écoulé termine la partie.", "game.grave.ok": "OK", "game.grave.time": "Temps restant", "game.grave.dead.wrong": "Mauvaise réponse !", "game.grave.dead.time": "Le temps est écoulé !", "game.grave.win": "Point de contrôle 100 atteint !", "game.grave.video": "Vidéo du point 100", "game.grave.end": "Terminer le jeu", "game.grave.keys": "Ctrl : pause · R : recommencer", "game.heart.name": "Caractère", "game.heart.how": "Bouge avec Q/A et D, vise avec la souris et clique pour tirer sur les taches noires. Ne les laisse pas toucher ton cœur.", "game.heart.dead": "Une tache noire a touché ton cœur !", "game.heart.win": "Point de contrôle 100 atteint !", "game.heart.wave": "Vague", "game.heart.keys": "Q/A : gauche · D : droite · Souris : viser, clic : tirer · Ctrl : pause · R : recommencer à 0", "game.heart.video": "Vidéo du point de contrôle 100", "game.knowledge.name": "Distraction", "game.knowledge.how": "Bouge le livre avec W/Z, A/Q, S et D. Ramasse toutes les pièces, mange une lettre arabe pour gagner du pouvoir pendant 5 secondes, puis mange le téléphone, la manette, le casque et la souris. Ne les laisse pas t'attraper.", "game.knowledge.dead": "Un objet a attrapé le livre !", "game.knowledge.win": "Niveau terminé !", "game.knowledge.keys": "W/Z : haut · A/Q : gauche · S : bas · D : droite · Ctrl : pause · R : recommencer à 0", "game.knowledge.video": "Vidéo du point de contrôle 100", "game.grave.q1": "Combien de fois par jour dois-tu prier les prières obligatoires (fard) ?", "game.grave.q1.a1": "2 fois", "game.grave.q1.a2": "5 fois", "game.grave.q1.a3": "11 fois", "game.grave.q1.a4": "8 fois", "game.grave.q1.why": "Les cinq prières fard quotidiennes sont Fajr, Dhuhr, Asr, Maghrib et Isha.", "game.grave.q2": "Quand pries-tu la prière du Witr ?", "game.grave.q2.a1": "À tout moment après Isha jusqu’à Fajr", "game.grave.q2.a2": "À tout moment de la journée", "game.grave.q2.a3": "Après Fajr seulement", "game.grave.q2.a4": "Pendant les jours blancs", "game.grave.q2.why": "Le Witr se prie la nuit, après Isha et avant Fajr.", "game.grave.q3": "Que disons-nous avant de manger ou de boire ?", "game.grave.q3.a1": "Alhamdulillah", "game.grave.q3.a2": "Subhan'Allah", "game.grave.q3.a3": "Bismillah", "game.grave.q3.a4": "Astaghfirullah", "game.grave.q3.why": "Nous commençons par Bismillah, au nom d’Allah, avant de manger ou de boire.", "game.grave.q4": "Que lisons-nous pour nous protéger des djinns ?", "game.grave.q4.a1": "Al-Kahf", "game.grave.q4.a2": "Al-Fatiha", "game.grave.q4.a3": "Ayat-ul Kursi", "game.grave.q4.a4": "Les 3 dernières sourates du Coran", "game.grave.q4.why": "Ayat-ul Kursi se lit pour la protection ; celui qui le lit la nuit a un gardien d’Allah jusqu’au matin.", "game.grave.q5": "Que lisons-nous pour nous protéger des épreuves du Dajjal ?", "game.grave.q5.a1": "Al-Kahf", "game.grave.q5.a2": "Al-Baqarah", "game.grave.q5.a3": "Yasin", "game.grave.q5.a4": "Les 3 dernières sourates du Coran", "game.grave.q5.why": "Lire et mémoriser les 10 premiers et/ou derniers versets de la sourate Al-Kahf protège des épreuves du Dajjal.", "game.grave.q6": "Que fait l’Istighfar sincère ?", "game.grave.q6.a1": "Il enlève tes péchés", "game.grave.q6.a2": "Il te protège du mal", "game.grave.q6.a3": "Il te donne de bonnes actions et des bénédictions", "game.grave.q6.a4": "Tout cela", "game.grave.q6.why": "L’istighfar sincère apporte pardon, protection, bonnes actions et bénédictions.", "game.grave.q7": "Combien de fois un musulman doit-il faire le Hajj dans sa vie ?", "game.grave.q7.a1": "Au moins 5 fois", "game.grave.q7.a2": "Chaque année", "game.grave.q7.a3": "Plus de 2", "game.grave.q7.a4": "Au moins une fois (si tu en es capable)", "game.grave.q7.why": "Le Hajj est obligatoire une fois dans la vie pour celui qui peut faire le voyage.", "game.grave.q8": "Quels péchés/actions te font sortir de l’islam ?", "game.grave.q8.a1": "Le shirk", "game.grave.q8.a2": "Le suicide", "game.grave.q8.a3": "L’abandon de la prière", "game.grave.q8.a4": "Tous", "game.grave.q8.why": "Le shirk, le suicide et l’abandon de la prière font tous partie des choses les plus graves qui font sortir de l’islam.", "game.grave.q9": "Quels péchés sont absolument impardonnables même après un Istighfar sincère ?", "game.grave.q9.a1": "Le riba", "game.grave.q9.a2": "La zina", "game.grave.q9.a3": "Le meurtre", "game.grave.q9.a4": "Aucun", "game.grave.q9.why": "Aucun : avec un istighfar et une tawbah sincères, Allah pardonne les péchés, ne désespère donc jamais de Sa miséricorde.", "game.grave.q10": "Quel Seigneur sers-tu ?", "game.grave.q10.a1": "Allah", "game.grave.q10.why": "Allah seul est notre Seigneur, et Lui seul mérite l’adoration.",
    'region.all': 'Toutes les régions', 'region.europe': 'Europe', 'region.asia': 'Asie',
    'region.africa': 'Afrique', 'region.americas.oceania': 'Amériques & Océanie',
    // Navigation & General
    'app.title': 'Salles Lofi Islamiques',
    'nav.rooms': 'Salles',
    'nav.quran': 'Coran',
    'nav.help': 'Aide',
    'language.selector': 'Langue',

    // Main page content
    'main.subtitle': 'Choisissez votre sanctuaire paisible pour la lecture du Coran et la réflexion. Chaque salle offre sa propre ambiance et ses sons uniques.',
    'main.message': 'Assalamu Aleykum Waramatullahi Wabarakatuh, chers frères et sœurs, je n\'ai pas beaucoup de connaissances pour créer des sites et je n\'ai pas l\'argent nécessaire pour investir dans mes projets. Donc j\'aimerais votre aide si vous aimez le concept que vous voyez devant vous. Je ne sais pas comment faire fonctionner cela, mais mes intentions sont d\'attirer plus de musulmans qui peuvent simplement se détendre et écouter, étudier ou lire le Coran dans un style lofi pour les personnes plus calmes. Pour les gens qui aiment la nature, la connaissance et la tranquillité d\'esprit. Alors n\'hésitez pas à m\'aider ou à utiliser mon site au maximum, qu\'Allah vous facilite les choses à tous et qu\'Allah vous récompense tous néanmoins.',
    'main.verse': '"Et c\'est Lui qui fait descendre la pluie du ciel, et Nous produisons par elle la végétation de toute sorte."',
    'main.verse.reference': '- Coran 6:99',
    'main.enter.room': 'Entrer dans la Salle',

    // Complete French room translations and remaining content

    'room.back': 'Retour aux Salles',
    'info.view': 'Afficher les infos', 'info.all.volume': 'Tout le volume', 'info.favourite': 'Favori', 'info.dark': 'Mode sombre', 'info.back': 'Maj — page principale', 'info.fullscreen': 'Échap — plein écran', 'info.adhaan': 'Adhan', 'info.quran': 'Coran',
    'room.fullscreen': 'Plein écran',
    'room.exit.fullscreen': 'Quitter le plein écran',
    'room.quran.click': 'Cliquez sur le Coran pour commencer à lire',
    'room.audio.warning': '⚠️ Fichiers audio non inclus - ajoutez les vôtres dans /public/sounds/',

    'quran.title': 'Noble Coran',
    'quran.select.surah': 'Sélectionner la Sourate',
    'quran.1.1.transliteration': 'Bismillahi r-rahmani r-raheem',
    'quran.1.1.translation': 'Au nom d\'Allah, le Tout Miséricordieux, le Très Miséricordieux.',

    'theme.title': 'Choisissez Votre Thème',
    'theme.subtitle': 'Sélectionnez un thème qui correspond à votre humeur et à l\'atmosphère désirée',
    'theme.current': 'Thème actuel',
    'theme.default': 'Par défaut',
    'theme.spring': 'Printemps',
    'theme.summer': 'Été',
    'theme.autumn': 'Automne',
    'theme.winter': 'Hiver',
    'theme.day': 'Cycle diurne',
    'theme.night': 'Cycle nocturne',
    'theme.rainy': 'Jours pluvieux',

    'help.title': 'Aidez-Moi',
    'help.subtitle': 'Soutenez ce projet et aidez-moi à l\'améliorer',

    // Ahadith
    'hadith.1.text': 'Le croyant n\'est pas celui qui mange à sa faim tandis que son voisin reste affamé.',
    'hadith.1.source': 'Al-Bukhari',
    'hadith.2.text': 'Aucun d\'entre vous ne croit vraiment tant qu\'il n\'aime pas pour son frère ce qu\'il aime pour lui-même.',
    'hadith.2.source': 'Al-Bukhari',
    'hadith.3.text': 'Les meilleurs des gens sont ceux qui profitent aux autres.',
    'hadith.3.source': 'Al-Bukhari',
    'hadith.4.text': 'Celui qui croit en Allah et au Jour dernier doit dire du bien ou se taire.',
    'hadith.4.source': 'Al-Bukhari',
    'hadith.5.text': 'Le monde est vert et beau, et Allah vous a nommés ses intendants sur lui.',
    'hadith.5.source': 'Muslim',
    'hadith.6.text': 'Une bonne parole est une charité.',
    'hadith.6.source': 'Al-Bukhari',
    'hadith.7.text': 'La personne forte n\'est pas celle qui peut terrasser quelqu\'un d\'autre. La personne forte est celle qui peut se contrôler quand elle est en colère.',
    'hadith.7.source': 'Al-Bukhari',
    'hadith.8.text': 'Celui qui ne fait pas preuve de miséricorde envers les gens, Allah ne lui fera pas miséricorde.',
    'hadith.8.source': 'Al-Bukhari',
    'hadith.9.text': 'La meilleure charité est celle donnée quand on a peu.',
    'hadith.9.source': 'Al-Bukhari',
    'hadith.10.text': 'La bonté est une marque de foi, et celui qui n\'est pas bon n\'a pas de foi.',
    'hadith.10.source': 'Muslim',

    // Clicker Game
    'clicker.title': 'Clicker Arcade',
    'clicker.instruction': 'Cliquez sur le paquet cadeau pour l\'ouvrir !',
    'clicker.dhikr.reminder': 'N\'oubliez jamais de faire le dhikr',
    'clicker.clicks.remaining': 'Clics restants',
    'clicker.clicked.times': 'Vous avez cliqué {count} fois !',
    'clicker.gift.opened': 'Cadeau Ouvert !',
    'clicker.open.another': 'Ouvrir Un Autre Cadeau',

    // Recitation Controls
    'recitation.start': 'Commencer la Récitation du Coran',
    'recitation.start.fatihah': 'Commencer Al-Fatihah',
    'recitation.surah.verse': 'Sourate {surah}, Verset {verse}',
    'recitation.audio.warning': '⚠️ Fichiers audio non inclus - ajoutez dans /public/quran-audio/',

    // Navigation
    'navigation.back': 'Retour',
  },
  de: {
    'clock.adhan.choose': 'Adhan (Gebetsruf)', 'clock.alarm': 'Alarm', 'clock.movement': 'Bewegung', 'clock.options': 'Uhr-Optionen', 'clock.test': 'Test', 'clock.test.hint': 'Sehen Sie, wie sich die Uhr zur Gebetszeit bewegt', 'clock.test.stop': 'Test stoppen', 'clock.adhan.madinah': 'Medina (Prophetenmoschee)', 'clock.adhan.beautiful': 'Schöner Adhan', 'dhikr.art.tally': 'Zähler', 'dhikr.art.count': 'Zählen', 'dhikr.art.reset': 'Zurücksetzen', 'dhikr.art.led': 'LED', 'component.bukhari.tooltip': 'Sahih al-Bukhari', 'component.calendar.tooltip': 'Islamischer Kalender', 'component.muslim.tooltip': 'Sahih Muslim', 'component.sound.tooltip': 'Sound-Einstellungen', 'controls.prayer.times': 'Gebetszeiten', 'sound.controls': 'Sound-Einstellungen', 'mat.pattern.squiggle-a': 'Schnörkel', 'mat.pattern.big-dots': 'Große Punkte', 'mat.pattern.waves-a': 'Wellen', 'mat.pattern.polka': 'Punkte', 'mat.pattern.grid-a': 'Gitter', 'mat.pattern.diagonal-a': 'Diagonale Streifen', 'mat.pattern.donuts': 'Ringe', 'mat.pattern.contour-a': 'Konturlinien', 'mat.pattern.chevron-a': 'Chevron', 'mat.pattern.wavy-bands': 'Wellenbänder', 'mat.pattern.diamond-sparkle': 'Rauten', 'mat.pattern.striped-checker': 'Gestreiftes Karo', 'mat.pattern.contour-b': 'Fließende Linien', 'mat.pattern.dot-gradient': 'Punktverlauf', 'mat.pattern.plus-grid': 'Pluszeichen', 'mat.pattern.circles-star': 'Kreise', 'mat.pattern.diamond-rows': 'Rautenreihen', 'mat.pattern.chevron-b': 'Dünnes Chevron', 'mat.pattern.fine-grid': 'Feines Gitter', 'mat.pattern.waves-b': 'Dünne Wellen', 'mat.pattern.sunburst': 'Sonnenstrahlen', 'mat.pattern.diagonal-b': 'Dünne diagonale Streifen', 'mat.pattern.squiggle-b': 'Gebogene Schnörkel', 'mat.pattern.checkerboard': 'Schachbrett', 'mat.pattern.square-dots': 'Quadrate', 'mat.pattern.lattice': 'Gitterwerk', 'mat.pattern.large-grid': 'Großes Gitter', 'mat.pattern.contour-c': 'Wellenlinien', 'mat.pattern.cross-lattice': 'Kreuzgitter', 'mat.pattern.rect.classic': 'Klassischer Mihrab', 'mat.pattern.rect.circles': 'Kreisrand', 'mat.pattern.rect.vine': 'Rankenrand', 'mat.pattern.rect.triangles': 'Dreieckrand', 'mat.pattern.rect.floral': 'Blumenrand', 'mat.pattern.rect.diamonds': 'Rautenrand', 'mat.pattern.rect.dots': 'Punktrand', 'mat.pattern.rect.stars': 'Sternrand', 'mat.pattern.rect.stripes': 'Streifenrand', 'mat.pattern.rect.checker': 'Karorand', 'mat.pattern.rect.lattice': 'Gitterrand', 'mat.pattern.rect.plain': 'Schlicht', 'mat.pattern.arch.classic': 'Gesteppt', 'mat.pattern.arch.triangles': 'Dreieckgitter', 'mat.pattern.arch.floral': 'Blumenbogen', 'mat.pattern.arch.stars': 'Sterne', 'mat.pattern.arch.crescent': 'Mondsichel', 'mat.pattern.arch.diamonds': 'Rauten', 'mat.pattern.arch.medallion': 'Medaillon', 'mat.pattern.arch.vine': 'Rankenbogen', 'mat.pattern.arch.dots': 'Punkte', 'mat.pattern.arch.mosque': 'Moschee', 'mat.pattern.arch.geometric': 'Geometrisch', 'mat.pattern.arch.plain': 'Schlicht',
    'book.text.size': 'Textgröße', 'book.ui.size': 'UI-Größe', 'sound.ambience.volume': 'Ambiente-Lautstärke (alle Klänge)',
    'room.chechnya.name': 'Tschetschenien', 'room.dagestan.name': 'Dagestan', 'room.egypt.name': 'Ägypten', 'room.georgia.name': 'Georgien', 'room.ingushetia.name': 'Inguschetien',
    'widget.resize': 'Ecke ziehen, um die Größe zu ändern',
    'widget.rotate': 'Ziehen zum Drehen, Doppelklick zum Zurücksetzen', 'widget.settings': 'Symbol-Einstellungen', 'widget.example': 'Beispiel', 'widget.copyAll': 'Stil in alle Räume kopieren', 'widget.addPreset': 'Zu Preset hinzufügen', 'widget.presets': 'Presets', 'widget.preset': 'Preset', 'widget.addToRoom': 'Zu diesem Raum hinzufügen', 'widget.copiedAll': 'In alle Räume kopiert', 'widget.presetAdded': 'Preset gespeichert', 'widget.presetApplied': 'Preset zu diesem Raum hinzugefügt', 'widget.deletePreset': 'Preset löschen', 'widget.addNewPreset': 'Neues Preset hinzufügen', 'widget.presetDeleted': 'Preset gelöscht', 'dhikr.colour.feather': 'Farbe Federn / Schnüre / Quaste', 'widget.section.patterns': 'Muster', 'widget.section.colors': 'Farben', 'widget.section.styles': 'Stile / Formen', 'widget.perspective': 'Perspektive', 'widget.perspective.depth': 'Tiefe', 'widget.perspective.hint': 'Ziehen Sie den Griff unten links am Symbol: die erste Bewegung entscheidet — seitwärts nur der Blickwinkel, hoch/runter nur die Tiefe.', 'widget.perspective.drag': 'Für Perspektive ziehen: seitwärts Blickwinkel, hoch/runter Tiefe', 'widget.pattern.none': 'Kein Muster', 'widget.pattern.dots': 'Punkte', 'widget.pattern.grid': 'Gitter', 'widget.pattern.diagonal': 'Diagonale Streifen', 'widget.pattern.diamonds': 'Rauten', 'widget.pattern.waves': 'Wellen', 'widget.pattern.rings': 'Ringe', 'widget.pattern.sparkle': 'Glitzer', 'dhikr.pattern.plain': 'Schlicht', 'dhikr.pattern.wood': 'Holzmaserung', 'dhikr.pattern.marble': 'Marmor', 'dhikr.pattern.dots': 'Punkte', 'dhikr.pattern.stripes': 'Streifen', 'dhikr.pattern.sparkle': 'Glitzer', 'dhikr.pose': 'Perlenpose', 'dhikr.pose.draped': 'Drapierte Schlaufe', 'dhikr.pose.hanging': 'Hängende Schlaufe', 'dhikr.pose.lying': 'Flach liegend', 'dhikr.pose.hint': 'Ziehen Sie jede Perle und jedes Schwanzteil im Beispiel in Position; die Schnüre und die Quaste hängen und biegen sich wie echte Schnur, und alles bleibt, wo Sie es lassen.', 'dhikr.pose.ball': 'Diese Perle ziehen', 'dhikr.pose.tail': 'Dieses Schwanzteil ziehen', 'dhikr.material': 'Perlenstil', 'dhikr.material.shiny': 'Glänzend', 'dhikr.material.woody': 'Holz', 'dhikr.material.marble': 'Marmor', 'dhikr.material.stone': 'Stein', 'dhikr.material.combo': 'Klein + groß türkise Tonne', 'dhikr.extras': 'Schwanz-Extras', 'dhikr.extras.feather': 'Federn + Perlen', 'dhikr.extras.strings': 'Schnüre', 'dhikr.extras.balls': 'Nur Perlen', 'dhikr.extras.feather-no-balls': 'Federn, keine Perlen', 'dhikr.extras.tassel': 'Lange Quaste', 'dhikr.extras.none': 'Keine', 'dhikr.colour.balls': 'Farbe der Perlen', 'dhikr.colour.extras': 'Farbe der Extras', 'dhikr.holder': 'Federhalter', 'dhikr.holder.gold': 'Gold', 'dhikr.holder.silver': 'Silber', 'dhikr.digital.style': 'Stil des Digitalzählers', 'dhikr.digital.diamond': 'Diamanten & Perlen', 'dhikr.digital.colour-buttons': 'Farbtasten, innen schwarz', 'dhikr.digital.same-colour': 'Eine Farbe, Band', 'dhikr.digital.phone': 'Handy-Zähler', 'dhikr.digital.ring': 'Ring mit Zähler', 'dhikr.digital.ring-plain': 'Schlichter Ring ohne Zähler', 'dhikr.digital.handheld': 'Handzähler mit Quaste', 'dhikr.colour.body': 'Gehäusefarbe', 'dhikr.colour.buttons': 'Farbe Tasten / Extras', 'dhikr.colour.phone': 'Handyfarbe', 'dhikr.colour.interface': 'Interface-Farbe', 'dhikr.colour.ring': 'Ringfarbe', 'dhikr.colour.tassel': 'Quastenfarbe', 'book.form.name.original': 'Original', 'book.form.name.flat': 'Flach', 'book.form.name.standing': 'Stehend',
    'mat.design.ornate': 'Verzierter Gebetsteppich', 'mat.design.quilted': 'Gesteppter Gebetsteppich', 'mat.design.rolled': 'Gerollter Gebetsteppich', 'mat.perspective': 'Bodenperspektive', 'mat.perspective.depth': 'Tiefe', 'mat.perspective.hint': 'Ziehen Sie den Griff unten links am Teppich: die erste Bewegung entscheidet — seitwärts nur der Blickwinkel, hoch/runter nur die Tiefe.', 'mat.perspective.drag': 'Für Perspektive ziehen: seitwärts Blickwinkel, hoch/runter Tiefe', 'mat.pov.above': 'Von oben', 'mat.pov.behind': 'Von hinten', 'mat.pov.left': 'Von links', 'mat.pov.right': 'Von rechts', 'mat.colour': 'Farbe des Gebetsteppichs', 'mat.colour.mat': 'Teppichfarbe', 'mat.colour.pattern': 'Musterfarbe', 'mat.pattern': 'Muster des Gebetsteppichs', 'mat.pattern.flowers': 'Blumen', 'mat.pattern.none': 'Kein Muster',
    'dhikr.tooltip': 'Dhikr-Zähler', 'sound.design.headphones': 'Over-Ear-Kopfhörer', 'sound.design.earbuds': 'Kabellose Ohrhörer', 'sound.design.sport': 'Sport-Ohrhörer', 'sound.design.speaker': 'Bluetooth-Lautsprecher', 'sound.design.studio': 'Studiomonitor', 'sound.design.party': 'Party-Lautsprecher', 'sound.design.wired': 'Kabel-Ohrhörer', 'sound.colour': 'Farbe des Sound-Symbols', 'dhikr.title': 'Dhikr-Zähler', 'dhikr.design.beads': 'Grüne Gebetskette', 'dhikr.design.stone': 'Steinerne Gebetskette', 'dhikr.design.digital': 'Digitaler Zähler', 'dhikr.colour': 'Farbe des Dhikr-Zählers', 'dhikr.count': 'Zählen', 'dhikr.reset': 'Zurücksetzen', 'dhikr.record': 'Rekord', 'dhikr.examples': 'Beispiele', 'dhikr.examples.title': 'Dhikr-Erinnerung', 'dhikr.close': 'Schließen', 'controls.dhikr': 'Dhikr-Zähler', 'dhikr.example.1': 'Gepriesen sei Allah.', 'dhikr.example.2': 'Alles Lob gebührt Allah.', 'dhikr.example.3': 'Es gibt keinen Gott außer Allah.', 'dhikr.example.4': 'Allah ist der Größte.', 'dhikr.example.5': 'Ich bitte Allah um Vergebung.', 'dhikr.example.6': 'Es gibt keine Kraft und keine Stärke außer bei Allah.', 'dhikr.example.7': 'Gepriesen und gelobt sei Allah.', 'dhikr.example.8': 'Gepriesen sei Allah, der Allergrößte.', 'dhikr.examples.verse': '"Wahrlich, im Gedenken an Allah finden die Herzen Ruhe" [ar-Ra\'d 13:28]',
    'controls.nasai': 'Sunan an-Nasa\'i', 'controls.abudawud': 'Sunan Abi Dawud', 'controls.tirmidhi': 'Jami at-Tirmidhi', 'controls.ibnmajah': 'Sunan Ibn Majah', 'controls.malik': 'Muwatta Malik', 'controls.ahmed': 'Musnad Ahmad', 'controls.darimi': 'Sunan ad-Darimi', 'hadith.topics.count': 'Hadithe', 'hadith.search.number': 'Zu Hadith-Nummer', 'hadith.go': 'Los', 'hadith.go.back': 'Zurück', 'quran.topics.count': 'Suren', 'quran.search.placeholder': 'Surennummer oder -name (z. B. 2, Al-Baqarah, 2:255)', 'quran.favourites': 'Lieblingsverse', 'quran.favourites.empty': 'Noch keine Lieblingsverse. Markieren Sie einen Vers beim Lesen mit einem Stern.', 'quran.favourite.toggle': 'Diesen Vers favorisieren', 'quran.verses.count': 'Verse', 'hadith.to': 'bis', 'hadith.favourites': 'Lieblings-Hadithe', 'hadith.favourites.empty': 'Noch keine Favoriten in diesem Buch. Markieren Sie einen Hadith beim Lesen mit einem Stern.', 'hadith.favourite.toggle': 'Diesen Hadith favorisieren', 'hadith.partial.note': 'Teilausgabe (Kapitel 8–30 noch nicht verfügbar)', 'hadith.arabic.only.note': 'Nur Arabisch — eine offizielle Übersetzung dieses Buches ist noch nicht verfügbar.', 'hadith.search.word.placeholder': 'Wort oder Hadith-Nummer (z. B. Miswak)', 'quran.search.word.placeholder': 'Wort, Sure oder Vers (z. B. Barmherzigkeit, 2:255)', 'book.search.searching': 'Suche im ganzen Buch…', 'book.search.results': 'Ergebnisse', 'book.search.showing.first': 'erste angezeigt:', 'book.search.none': 'Keine Treffer für',
    'book.form.flat': 'Buch flach hinlegen', 'book.form.standing': 'Buch aufstellen', 'book.form.original': 'Originalbuch', 'book.colour': 'Buchfarbe', 'book.colour.custom': 'Farbe wählen',
    'calendar.shape.front': 'Kalender Vorderansicht', 'calendar.shape.left-wall': 'Kalender an linker Wand', 'calendar.shape.right-wall': 'Kalender an rechter Wand', 'calendar.colour': 'Kalenderfarbe', 'calendar.colour.custom': 'Farbe wählen',
    'clock.round': 'Runde Uhr', 'clock.format.square-text': 'Eckige Uhr mit Text', 'clock.format.round-analog': 'Runde Analoguhr', 'clock.format.round-digital': 'Runde Digitaluhr', 'clock.format.square-digital': 'Eckige Digitaluhr', 'clock.format.round': 'Runde Uhr', 'clock.format.digital': 'Digitaler Wecker', 'clock.format.pocket': 'Taschenuhr', 'clock.format.wrist': 'Armbanduhr', 'clock.format.alarm': 'Wecker', 'clock.format.grandfather': 'Standuhr', 'clock.format.cuckoo': 'Kuckucksuhr', 'clock.format.hourglass': 'Gebets-Sanduhr', 'clock.colour.rim': 'Randfarbe (um das Zifferblatt)', 'clock.colour.original': 'Originale Randfarbe', 'clock.face.dark': 'Dunkles Zifferblatt', 'clock.colour.body': 'Gehäusefarbe (Gehäuse / Armband)', 'clock.colour.accent': 'Farbe der tickenden Teile (Pendel / Gewichte / Kette)', 'clock.colour.digits': 'Ziffernfarbe', 'clock.colour.originalExtra': 'Originalfarbe', 'clock.material': 'Material (nur Gehäuse)', 'clock.material.none': 'Kein Material', 'clock.material.leather': 'Leder', 'clock.material.wood': 'Holz', 'clock.material.stone': 'Stein', 'clock.material.bricks': 'Ziegel', 'clock.material.solid': 'Einfarbig', 'clock.material.shiny': 'Glänzend', 'clock.material.glass': 'Glas', 'clock.square': 'Eckige Uhr', 'clock.colour': 'Uhrfarbe',
    'clock.colour.black': 'Schwarz', 'clock.colour.transparent': 'Transparent', 'clock.colour.white': 'Weiß', 'clock.colour.gold': 'Gold',
    'filter.all': 'Alle', 'filter.favourites': 'Favoriten', 'filter.cantchoose': 'Kann nicht wählen', 'filter.favourites.empty': 'Noch keine Lieblingsräume — tippe auf den Stern bei einem Raum.', 'filter.chilling': 'Entspannen', 'filter.sports': 'Sport',
    'sound.cooking': 'Kochen', 'sound.dishes': 'Geschirr', 'sound.match': 'Spiel', 'sound.people': 'Menschenstimmen', 'sound.mumbling': 'Familienstimmen', 'sound.traffic': 'Verkehr', 'sound.basketball': 'Basketballspiel', 'sound.tennis': 'Tennismatch', 'sound.badminton': 'Badmintonhalle', 'sound.lake': 'Seewasser',
    'sound.american-football': 'American Football', 'sound.archery': 'Bogenschießen', 'sound.bowling': 'Bowling', 'sound.boxing': 'Boxen', 'sound.chess': 'Schachfiguren', 'sound.cycling': 'Radfahren', 'sound.fishing': 'Angelrolle', 'sound.golf': 'Golfschläge', 'sound.weights': 'Gewichte', 'sound.ice-hockey': 'Eishockey', 'sound.skateboard': 'Skateboard', 'sound.skiing': 'Skifahren', 'sound.surf': 'Surfwellen', 'sound.swimming': 'Schwimmbad', 'sound.table-tennis': 'Tischtennis', 'sound.volleyball': 'Volleyball',
    'sound.bus-cozy': 'Gemütlicher Bus', 'sound.bus-noisy': 'Lauter Bus', 'sound.plane-cabin': 'Flugzeugkabine', 'sound.plane-flying': 'Fliegendes Flugzeug', 'sound.plane-quiet': 'Ruhiges Flugzeug', 'sound.tram-cozy': 'Gemütliche Tram', 'sound.tram-full': 'Volle Tram', 'sound.tram-silent': 'Stille Tram', 'sound.train-empty': 'Leerer Zug', 'sound.train-cozy': 'Gemütlicher Zug',
    'sound.boat-cozy': 'Gemütliches Boot', 'sound.boat-sailing': 'Segelboot', 'sound.boat-pirate': 'Piratenschiff', 'sound.boat-cruise': 'Kreuzfahrt-Lounge', 'sound.car-driving': 'Fahrendes Auto', 'sound.car-redlight': 'Rote Ampel', 'sound.car-riding': 'Autofahrt',
    'alive.title': 'Tiere',
    'alive.bees': 'Bienen', 'alive.big-cat': 'Großkatze', 'alive.birds': 'Vögel', 'alive.cats': 'Katzen',
    'alive.chickens': 'Hühner', 'alive.cockatiels': 'Nymphensittiche', 'alive.cows': 'Kühe',
    'alive.crickets': 'Grillen', 'alive.crows': 'Krähen', 'alive.dogs': 'Hunde', 'alive.dolphins': 'Delfine',
    'alive.fish': 'Fische', 'alive.goats': 'Ziegen', 'alive.hen': 'Henne', 'alive.horses': 'Pferde',
    'alive.humans': 'Menschen', 'alive.hyenas': 'Hyänen', 'alive.monkey': 'Affe', 'alive.mosquitoes': 'Mücken', 'alive.owl': 'Eule', 'alive.budgies': 'Wellensittiche',
    'alive.sheep': 'Schafe', 'alive.snakes': 'Schlangen', 'alive.toad': 'Kröte',
    'alive.whales': 'Wale', 'alive.wolves': 'Wölfe',
    'filter.mechanics': 'Mechanik', 'filter.transport': 'Transport', 'filter.outside': 'Draußen', 'filter.cities': 'Städte',
    'filter.worlds': 'Welten', 'filter.fantasy': 'Fantasy', 'filter.games': 'Spiele', 'room.game-room.name': 'Spielzimmer', "common.close": "Schließen", "game.play": "Spielen", "game.title": "Spielzimmer", "game.store": "Shop", "game.records": "Rekorde", "game.gallery": "Galerie", "game.gallery.locked": "Gesperrtes Video", "game.pts": "Pkt.", "game.window": "Spiel", "game.shop.free": "Kostenlos", "game.shop.page": "Seite", "game.shop.prev": "Vorherige Seite", "game.shop.next": "Nächste Seite", "game.shop.books-styles": "Alle Bücher kaufen", "game.shop.clocks-styles": "Alle Uhren kaufen", "game.shop.mats-styles": "Alle Gebetsteppiche kaufen", "game.shop.headphones-styles": "Alle Kopfhörer kaufen", "game.shop.dhikr-styles": "Alle Dhikr-Artikel kaufen", "game.shop.calendars-styles": "Alle Kalender kaufen", "game.shop.books-patterns": "Alle Buchmuster und Farben kaufen", "game.shop.headphones-patterns": "Alle Kopfhörermuster und Farben kaufen", "game.shop.dhikr-patterns": "Alle Dhikr-Muster und Farben kaufen", "game.shop.mats-patterns": "Alle Gebetsteppichmuster und Farben kaufen", "game.shop.clocks-patterns": "Alle Uhrenmuster und Farben kaufen", "game.shop.calendars-patterns": "Alle Kalendermuster und Farben kaufen", "game.records.choose": "Wähle das Land, das du vertrittst", "game.records.players": "Spieler", "game.records.change": "Land ändern", "game.records.country.ingushetia": "Inguschetien", "game.records.country.chechnya": "Tschetschenien", "game.records.country.dagestan": "Dagestan", "game.locked": "Gesperrt — im Shop des Spielzimmers kaufen", 'filter.fantasy.empty': 'Fantasy-Räume kommen bald — inspiriert von Filmen, Cartoons, Serien und Anime.', 'filter.search.rooms': 'Räume suchen...', "game.sirat.name": "Sirat", "game.sirat.how": "Tippe mit dem Finger oder drücke die Leertaste, um zu springen, weiche den Pins aus und überquere die Brücke sicher.", "game.sirat.start": "Tippen, klicken oder Leertaste zum Starten", "game.sirat.pause": "Pause", "game.sirat.resume": "Weiter", "game.sirat.restart": "Neustart", "game.sirat.paused": "Pausiert", "game.sirat.checkpoint": "Checkpoint", "game.sirat.best": "Bestleistung", "game.sirat.dead": "Der Ball traf einen Pin!", "game.sirat.dhikr.total": "Dhikr-Punkte gesamt", "game.sirat.dhikr.need": "Du brauchst", "game.sirat.use.checkpoint": "Für Checkpoint nutzen", "game.sirat.main.page": "Zur Hauptseite", "game.sirat.keys": "Leertaste / Tippen: springen · Ctrl: Pause · R: Neustart ab 0", "game.sirat.video": "Checkpoint-100-Video", "game.mode.easy": "einfacher Modus", "game.mode.hard": "schwerer Modus", "game.test.mode": "Testmodus — noch zählt nichts", "game.sirat.highscore": "Highscore", "game.sirat.hard.how": "Schwerer Modus: doppelte Geschwindigkeit. Tippe in der Luft noch einmal für einen Doppelsprung, auch über Pins in der Luft.", "game.scales.name": "Waage", "game.scales.how": "Bewege den Korb mit Maus/Fingern. Fange die erlaubten Dinge und meide das Haram", "game.scales.hard.how": "Schwerer Modus: startet mit der Geschwindigkeit von Checkpoint 50 im einfachen Modus, Punkte starten trotzdem bei 0, und es wird nur schneller.", "game.scales.play": "Spielen", "game.scales.bad": "Schlecht", "game.scales.dead": "Du hast 10 schlechte Gegenstände gefangen!", "game.scales.win": "Checkpoint 100 erreicht!", "game.scales.continue": "Weiter", "game.scales.video": "Checkpoint-100-Video", "game.scales.keys": "Maus / Finger: Korb bewegen · Ctrl: Pause · R: Neustart ab 0", "game.grave.name": "Grab", "game.grave.how": "Beantworte jede Frage richtig. Ein Fehler oder keine Zeit mehr beendet den Lauf.", "game.grave.ok": "OK", "game.grave.time": "Verbleibende Zeit", "game.grave.dead.wrong": "Falsche Antwort!", "game.grave.dead.time": "Die Zeit ist um!", "game.grave.win": "Checkpoint 100 erreicht!", "game.grave.video": "Video zu Kontrollpunkt 100", "game.grave.end": "Spiel beenden", "game.grave.keys": "Ctrl: Pause · R: Neustart", "game.heart.name": "Charakter", "game.heart.how": "Bewege dich mit Q/A und D, ziele mit der Maus und klicke, um auf die schwarzen Flecken zu schießen. Lass sie dein Herz nicht berühren.", "game.heart.dead": "Ein schwarzer Fleck hat dein Herz berührt!", "game.heart.win": "Checkpoint 100 erreicht!", "game.heart.wave": "Welle", "game.heart.keys": "Q/A: links · D: rechts · Maus: zielen, Klick: schießen · Ctrl: Pause · R: Neustart ab 0", "game.heart.video": "Checkpoint-100-Video", "game.knowledge.name": "Ablenkung", "game.knowledge.how": "Bewege das Buch mit W/Z, A/Q, S und D. Sammle alle Münzen, iss einen arabischen Buchstaben, um 5 Sekunden Kraft zu bekommen, und iss dann Handy, Controller, Kopfhörer und Maus. Lass dich nicht fangen.", "game.knowledge.dead": "Ein Gegenstand hat das Buch gefangen!", "game.knowledge.win": "Level geschafft!", "game.knowledge.keys": "W/Z: hoch · A/Q: links · S: runter · D: rechts · Ctrl: Pause · R: Neustart ab 0", "game.knowledge.video": "Checkpoint-100-Video", "game.grave.q1": "Wie oft am Tag musst du die Pflichtgebete (Fard) beten?", "game.grave.q1.a1": "2-mal", "game.grave.q1.a2": "5-mal", "game.grave.q1.a3": "11-mal", "game.grave.q1.a4": "8-mal", "game.grave.q1.why": "Die fünf täglichen Fard-Gebete sind Fajr, Dhuhr, Asr, Maghrib und Isha.", "game.grave.q2": "Wann betest du das Witr-Gebet?", "game.grave.q2.a1": "Jederzeit nach Isha bis Fajr", "game.grave.q2.a2": "Jederzeit am Tag", "game.grave.q2.a3": "Nur nach Fajr", "game.grave.q2.a4": "An den weißen Tagen", "game.grave.q2.why": "Witr wird nachts gebetet, nach Isha und vor Fajr.", "game.grave.q3": "Was sagen wir vor dem Essen oder Trinken?", "game.grave.q3.a1": "Alhamdulillah", "game.grave.q3.a2": "Subhan'Allah", "game.grave.q3.a3": "Bismillah", "game.grave.q3.a4": "Astaghfirullah", "game.grave.q3.why": "Wir beginnen mit Bismillah, im Namen Allahs, vor dem Essen oder Trinken.", "game.grave.q4": "Was lesen wir, um uns vor den Dschinn zu schützen?", "game.grave.q4.a1": "Al-Kahf", "game.grave.q4.a2": "Al-Fatiha", "game.grave.q4.a3": "Ayat-ul Kursi", "game.grave.q4.a4": "Die letzten 3 Suren des Korans", "game.grave.q4.why": "Ayat-ul Kursi wird zum Schutz gelesen; wer es nachts liest, hat einen Wächter von Allah bis zum Morgen.", "game.grave.q5": "Was lesen wir zum Schutz vor den Prüfungen des Dajjal?", "game.grave.q5.a1": "Al-Kahf", "game.grave.q5.a2": "Al-Baqarah", "game.grave.q5.a3": "Yasin", "game.grave.q5.a4": "Die letzten 3 Suren des Korans", "game.grave.q5.why": "Die ersten und/oder letzten 10 Verse der Sure Al-Kahf zu lesen und auswendig zu lernen schützt vor den Prüfungen des Dajjal.", "game.grave.q6": "Was bewirkt aufrichtiger Istighfar?", "game.grave.q6.a1": "Er entfernt deine Sünden", "game.grave.q6.a2": "Er schützt dich vor Schaden", "game.grave.q6.a3": "Er gibt dir gute Taten und Segnungen", "game.grave.q6.a4": "Alles davon", "game.grave.q6.why": "Aufrichtiger Istighfar bringt Vergebung, Schutz, gute Taten und Segnungen.", "game.grave.q7": "Wie oft muss ein Muslim in seinem Leben den Haddsch machen?", "game.grave.q7.a1": "Mindestens 5-mal", "game.grave.q7.a2": "Jedes Jahr", "game.grave.q7.a3": "Mehr als 2", "game.grave.q7.a4": "Mindestens einmal (wenn du dazu fähig bist)", "game.grave.q7.why": "Der Haddsch ist einmal im Leben Pflicht für jeden, der die Reise machen kann.", "game.grave.q8": "Welche Sünden/Handlungen bringen dich aus dem Islam?", "game.grave.q8.a1": "Schirk", "game.grave.q8.a2": "Selbstmord", "game.grave.q8.a3": "Das Gebet aufgeben", "game.grave.q8.a4": "Alle davon", "game.grave.q8.why": "Schirk, Selbstmord und das Aufgeben des Gebets gehören alle zu den schwerwiegendsten Dingen, die einen Menschen aus dem Islam bringen.", "game.grave.q9": "Welche Sünden sind selbst nach aufrichtigem Istighfar absolut unverzeihlich?", "game.grave.q9.a1": "Riba", "game.grave.q9.a2": "Zina", "game.grave.q9.a3": "Mord", "game.grave.q9.a4": "Keine", "game.grave.q9.why": "Keine: Mit aufrichtigem Istighfar und Tauba vergibt Allah Sünden, verzweifle also nie an Seiner Barmherzigkeit.", "game.grave.q10": "Welchem Herrn dienst du?", "game.grave.q10.a1": "Allah", "game.grave.q10.why": "Allah allein ist unser Herr, und Er allein ist der Anbetung würdig.",
    'region.all': 'Alle Regionen', 'region.europe': 'Europa', 'region.asia': 'Asien',
    'region.africa': 'Afrika', 'region.americas.oceania': 'Amerika & Ozeanien',
    // All German translations including theme selector
    'app.title': 'Islamische Lofi Räume',


    'theme.title': 'Wählen Sie Ihr Thema',
    'theme.subtitle': 'Wählen Sie ein Thema, das zu Ihrer Stimmung und der gewünschten Atmosphäre passt',
    'theme.current': 'Aktuelles Thema',
    'theme.default': 'Standard',
    'theme.spring': 'Frühling',
    'theme.summer': 'Sommer',
    'theme.autumn': 'Herbst',
    'theme.winter': 'Winter',
    'theme.day': 'Tag-Zyklus',
    'theme.night': 'Nacht-Zyklus',
    'theme.rainy': 'Regentage',

    'help.title': 'Helfen Sie Mir',

    // Ahadith
    'hadith.1.text': 'Der Gläubige ist nicht derjenige, der sich satt isst, während sein Nachbar hungrig bleibt.',
    'hadith.1.source': 'Al-Bukhari',
    'hadith.2.text': 'Keiner von euch glaubt wirklich, bis er für seinen Bruder liebt, was er für sich selbst liebt.',
    'hadith.2.source': 'Al-Bukhari',
    'hadith.3.text': 'Die besten Menschen sind diejenigen, die anderen nutzen.',
    'hadith.3.source': 'Al-Bukhari',
    'hadith.4.text': 'Wer an Allah und den Jüngsten Tag glaubt, soll Gutes sprechen oder schweigen.',
    'hadith.4.source': 'Al-Bukhari',
    'hadith.5.text': 'Die Welt ist grün und schön, und Allah hat euch zu seinen Verwaltern über sie ernannt.',
    'hadith.5.source': 'Muslim',
    'hadith.6.text': 'Ein gutes Wort ist Wohltätigkeit.',
    'hadith.6.source': 'Al-Bukhari',
    'hadith.7.text': 'Die starke Person ist nicht die, die jemand anderen niederzwingen kann. Die starke Person ist die, die sich selbst kontrollieren kann, wenn sie wütend ist.',
    'hadith.7.source': 'Al-Bukhari',
    'hadith.8.text': 'Wer den Menschen keine Barmherzigkeit zeigt, dem wird Allah keine Barmherzigkeit zeigen.',
    'hadith.8.source': 'Al-Bukhari',
    'hadith.9.text': 'Die beste Wohltätigkeit ist die, die gegeben wird, wenn man wenig hat.',
    'hadith.9.source': 'Al-Bukhari',
    'hadith.10.text': 'Freundlichkeit ist ein Zeichen des Glaubens, und wer nicht freundlich ist, hat keinen Glauben.',
    'hadith.10.source': 'Muslim',

    // Clicker Game
    'clicker.title': 'Klicker Spielhalle',
    'clicker.instruction': 'Klicken Sie auf das Geschenkpaket, um es zu öffnen!',
    'clicker.dhikr.reminder': 'Vergessen Sie nie, Dhikr zu machen',
    'clicker.clicks.remaining': 'Verbleibende Klicks',
    'clicker.clicked.times': 'Sie haben {count} Mal geklickt!',
    'clicker.gift.opened': 'Geschenk Geöffnet!',
    'clicker.open.another': 'Ein Anderes Geschenk Öffnen',

    // Recitation Controls
    'recitation.start': 'Koran-Rezitation Starten',
    'recitation.start.fatihah': 'Al-Fatihah Starten',
    'recitation.surah.verse': 'Sure {surah}, Vers {verse}',
    'recitation.audio.warning': '⚠️ Audiodateien nicht enthalten - hinzufügen zu /public/quran-audio/',

    // Navigation
    'navigation.back': 'Zurück',
    'room.fullscreen': 'Vollbild',
    'info.view': 'Infos anzeigen', 'info.all.volume': 'Gesamtlautstärke', 'info.favourite': 'Favorit', 'info.dark': 'Dunkelmodus', 'info.back': 'Shift — Hauptseite', 'info.fullscreen': 'Escape — Vollbild', 'info.adhaan': 'Adhan', 'info.quran': 'Koran',
    'room.exit.fullscreen': 'Vollbild beenden',
  }
};

// Languages with a hand-written dictionary below.
const DICT_LANGUAGES = ['en', 'ru', 'nl', 'fr', 'de'];
// Right-to-left scripts among the catalog. The room layout stays LTR
// (flipping it would break the positioned room widgets); text blocks
// use dir="auto" so RTL text still renders correctly.
export const RTL_LANGUAGES = ['ur', 'fa', 'ps', 'ug', 'he', 'ku'];

// Shareable language links: the current language always lives in the
// URL as ?lang=<code>, so copying the link and sending it to someone
// opens the site for them in that same language. Only the language
// travels — every other setting stays whatever the receiver already
// had (or the defaults if they have never visited). A language that
// arrives via the URL is NOT written to the receiver's saved
// preference; only picking a language in the picker saves it, so a
// shared link never permanently overrides their own choice.
// Abbreviations used in shared links: Chechen is "Che" and Ingush
// is "Ing"; every other language uses its standard abbreviation
// (its catalog code, e.g. ru, nl, ar-style two/three letters).
const SHARE_CODE: Record<string, string> = { ce: 'Che', inh: 'Ing' };
const shareCodeFor = (lang: Language) => SHARE_CODE[lang] ?? lang;

const languageFromUrl = (): Language | null => {
  try {
    const params = new URLSearchParams(window.location.search);
    const raw = (params.get('lang') ?? params.get('language'))?.toLowerCase();
    // Accept the share abbreviations (Che/Ing) and the catalog codes.
    const code = raw === 'che' ? 'ce' : raw === 'ing' ? 'inh' : raw;
    return code && LANGUAGE_CODES.includes(code) ? code : null;
  } catch {
    return null;
  }
};

const syncLanguageToUrl = (lang: Language) => {
  try {
    const url = new URL(window.location.href);
    const shareCode = shareCodeFor(lang);
    if (url.searchParams.get('lang') === shareCode && !url.searchParams.has('language')) return;
    url.searchParams.set('lang', shareCode);
    url.searchParams.delete('language');
    // replaceState (not push) so changing language adds no history
    // entries; keep the router's history state untouched.
    window.history.replaceState(window.history.state, '', url);
  } catch { /* URL sync is best-effort */ }
};

export const TranslationProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [language, setLanguage] = useState<Language>(() => {
    // A shared link's language wins over the saved preference for
    // this visit; without one, the saved preference (or English).
    const fromUrl = languageFromUrl();
    if (fromUrl) return fromUrl;
    const saved = localStorage.getItem('app-language');
    return saved && LANGUAGE_CODES.includes(saved) ? saved : 'en';
  });
  // Machine-translated UI strings, keyed by translation KEY (not by
  // English source text) so a cached MT result for one string can
  // never leak into a different key that happens to share the same
  // English text. Hand-written dictionary entries always win in t().
  const [mtStrings, setMtStrings] = useState<Record<string, string>>({});

  const handleSetLanguage = useCallback((lang: Language) => {
    setLanguage(lang);
    localStorage.setItem('app-language', lang);
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    // Keep ?lang= in the address bar in step with the language on
    // screen (including on first load), so a copied link always
    // carries the language the sender was using.
    syncLanguageToUrl(language);
  }, [language]);

  useEffect(() => {
    let cancelled = false;
    const dict = translations as Record<string, Record<string, string>>;
    if (language === 'en') {
      setMtStrings({});
      return;
    }
    // Room names included: they follow the selected language via MT.
    // Visible-first: filters, room names and sound labels translate
    // before long body strings, so the selector updates immediately.
    // Icon settings (A Patterns / B Colours / C Styles) first, so
    // opening them right after a language change never shows English
    // while the rest of the site is still translating.
    const rank = (key: string) =>
      key.startsWith('common.') || key.startsWith('game.') || key.startsWith('widget.') || key.startsWith('mat.') || key.startsWith('dhikr.') || key.startsWith('clock.') || key.startsWith('book.colour') || key.startsWith('book.form') || key.startsWith('calendar.shape') || key.startsWith('calendar.colour') || key.startsWith('sound.design') || key.startsWith('sound.colour') ? 0
      : key.startsWith('filter.') || key.startsWith('region.') ? 1
      : key.startsWith('room.') && key.endsWith('.name') ? 2
      : key.startsWith('room.fullscreen') || key.startsWith('room.exit.fullscreen') || key.startsWith('sound.') || key.startsWith('alive.') || key.startsWith('nav.') || key.startsWith('book.') || key.startsWith('hadith.') || key.startsWith('quran.') || key.startsWith('prayers.') || key.startsWith('controls.') || key.startsWith('component.') ? 3 : 4;
    // Only keys WITHOUT a hand-written dictionary entry are sent to
    // MT — dictionary strings are never machine-translated, so a
    // stale MT cache entry can never override them.
    const entries = Object.entries(dict.en)
      .filter(([key]) => !dict[language]?.[key])
      .sort(([a], [b]) => rank(a) - rank(b));
    const byKey = (bySource: Record<string, string>) => {
      const out: Record<string, string> = {};
      for (const [key, value] of entries) {
        if (bySource[value]) out[key] = bySource[value];
      }
      return out;
    };
    translateBatch(entries.map(([, value]) => value), language, (partial) => {
      if (!cancelled) setMtStrings(byKey(partial));
    }).then((all) => {
      if (!cancelled) setMtStrings(byKey(all));
    }).catch(() => { /* stay English */ });
    return () => { cancelled = true; };
  }, [language]);

  const t = useCallback((key: string): string => {
    const dict = translations as Record<string, Record<string, string>>;
    // Hand-written dictionary always wins over machine translation.
    const own = dict[language]?.[key];
    if (own) return own;
    const english = dict.en?.[key] ?? key;
    return mtStrings[key] ?? english;
  }, [language, mtStrings]);

  const value = useMemo(() => ({
    language,
    setLanguage: handleSetLanguage,
    t,
  }), [language, handleSetLanguage, t]);

  return (
    <TranslationContext.Provider value={value}>
      {children}
    </TranslationContext.Provider>
  );
};

export const useTranslation = () => {
  const context = useContext(TranslationContext);
  if (context === undefined) {
    throw new Error('useTranslation must be used within a TranslationProvider');
  }
  return context;
};
