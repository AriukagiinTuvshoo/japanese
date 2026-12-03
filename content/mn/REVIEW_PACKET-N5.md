# MN хяналтын багц — N5 (40 зүйл)

Огноо: 2026-12-03 · эх сурвалж: `public/data/vocab/n5.json`

Шийдвэр бүрийг CLI-ээр бичнэ (гараар засахгүй):

```bash
node scripts/review-mn.mjs set <id> --status reviewed --value "зөв монгол утга"
node scripts/review-mn.mjs set <id> --status rejected
```

| # | үг | уншлага | англи | одоогийн MN | id |
|---|---|---|---|---|---|
| 1 | １１月 | じゅういちがつ | November; eleventh month of the lunar calendar | 11 дүгээр сар | `j1334480` |
| 2 | １１時 | じゅういちじ | eleven o'clock | 11 цаг | `j2845370` |
| 3 | １２月 | じゅうにがつ | December; twelfth month of the lunar calendar | 12 дугаар сар | `j1334910` |
| 4 | １月 | いちがつ | January; first month of the lunar calendar | 1 дүгээр сар | `j1162120` |
| 5 | ２２日 | にじゅうににち | twenty-second day of the month; twenty-two days | сарын 22-ны өдөр | `j2738190` |
| 6 | ２月 | にがつ | February; second month of the lunar calendar | 2 дугаар сар | `j1461560` |
| 7 | ２時 | にじ | two o'clock | 2 цаг | `j2612170` |
| 8 | ３月 | さんがつ | March; third month of the lunar calendar | 3 дугаар сар | `j1300250` |
| 9 | ３時 | さんじ | 3 o'clock; afternoon snack (eaten around 3 o'clock); three ages of the dharma | 3 цаг; 3 цагийн амт | `j1300520` |
| 10 | ４月 | しがつ | April; fourth month in the lunar calendar | 4 дугаар сар | `j1307180` |
| 11 | ４時 | よじ | four o'clock | 4 цаг | `j1307230` |
| 12 | ５月 | ごがつ | May; fifth month of the lunar calendar | 5 дугаар сар | `j1268170` |
| 13 | ５時 | ごじ | five o'clock | 5 цаг | `j2845367` |
| 14 | ６月 | ろくがつ | June; sixth month of the lunar calendar | 6 дугаар сар | `j1561330` |
| 15 | ７月 | しちがつ | July; seventh month of the lunar calendar | 7 дугаар сар | `j1319280` |
| 16 | ７時 | しちじ | seven o'clock | 7 цаг | `j2845363` |
| 17 | ８月 | はちがつ | August; eighth month of the lunar calendar | 8 дугаар сар | `j1476730` |
| 18 | ８時 | はちじ | eight o'clock | 8 цаг | `j2845368` |
| 19 | ９月 | くがつ | September; ninth month of the lunar calendar | 9 дүгээр сар | `j1243660` |
| 20 | ９時 | くじ | nine o'clock | 9 цаг | `j2845349` |
| 21 | あさって | あさって | day after tomorrow | нөгөөдөр | `b3b4041c52` |
| 22 | あそこ | あそこ | over there | тэнд | `bee501faf0` |
| 23 | あちら | あちら | there | тэнд (хүндэтгэлтэй) | `34e6f7d220` |
| 24 | あっち | あっち | over there | тэнд (зөөлөн) | `60dd63379e` |
| 25 | あなた | あなた | you | чи, та | `afdf384f68` |
| 26 | あの | あの | that over there | тэр (холын) | `ac4706068b` |
| 27 | あの人 | あのひと | he; she; that person | тэр хүн | `j1000440` |
| 28 | アパート | アパート | apartment | орон сууц | `0cf05b3a0d` |
| 29 | あびる | あびる | to bathe; to shower | шүршүүрт орох, угаах | `a5aceb6426` |
| 30 | あまり | あまり | not very | тийм ч их биш | `eac90e8e98` |
| 31 | ありがとう | ありがとう | Thank you | баярлалаа | `93461820fe` |
| 32 | ある | ある | to be; to have (used for inanimate objects) | байх, байгаа (эд зүйлд) | `ac08788418` |
| 33 | ある人 | あるひと | someone (unspecified, but someone in particular); a certain person | нэг хүн, тодорхой хүн | `j1153620` |
| 34 | あれ | あれ | that | тэр (өндөр) | `d727a76b22` |
| 35 | いい | いい | good | сайн, гайхалтай | `e37a087c0f` |
| 36 | いいえ | いいえ | no | үгүй | `6d4596ae46` |
| 37 | いかが | いかが | how | ямар, яаж (хүндэтгэлтэй) | `a3f296ad9a` |
| 38 | いくつ | いくつ | how many?; how old? | хэдэн, хэдтэй | `026ae57b50` |
| 39 | いくら | いくら | how much? | хэд (үнэ) | `4fc98c6938` |
| 40 | いす | いす | chair | сандал | `d305fa14a8` |

## Жишээ өгүүлбэр

**あさって** (`b3b4041c52`)
- あさって彼にここへ来てもらうつもりです。
  - MN: Маргааш нь би түүнийг энд ирүүлэх болно.
  - EN: I will have him come here the day after tomorrow.
- あさって、時間がありませんか。
  - MN: Маргааш нь чамд зав байна уу?
  - EN: Do you have time the day after tomorrow?

**あそこ** (`bee501faf0`)
- 先生、アソコがかゆいんです。
  - MN: Эмч ээ, миний ууц загатнаад байна.
  - EN: Doctor, I've got an itch in my crotch.
- あそこのスポーツカーを見なさい。
  - MN: Тэнд байгаа спорт машиныг хараарай.
  - EN: Look at the sports car over there.

**あちら** (`34e6f7d220`)
- こっちの本はあっちの本よりやさしい。
  - MN: Эдгээр номууд нь эдгээр номуудаас илүү хялбар байдаг.
  - EN: These books are easier than those books.
- あちらに着いたら手紙をください。
  - MN: Тэнд очоод над руу бичээрэй.
  - EN: Please write to me when you get there.

**あっち** (`60dd63379e`)
- こっちの本はあっちの本よりやさしい。
  - MN: Эдгээр номууд нь эдгээр номуудаас илүү хялбар байдаг.
  - EN: These books are easier than those books.
- あっちにエレベーターがあるみたいだよ。
  - MN: Тэнд цахилгаан шат байгаа бололтой.
  - EN: It looks like there's an elevator over there.

**あなた** (`afdf384f68`)
- ねえあなたたち行かないで。
  - MN: Битгий яваарай, хонгорууд минь.
  - EN: Don't go, dears.
- どちらの本があなたのものですか。
  - MN: Аль ном таных вэ?
  - EN: Which book is yours?

**あの** (`ac4706068b`)
- あのおいしいワインをなぜ飲まないんだい。
  - MN: Яагаад тэр амттай дарсыг хэрэглэж болохгүй гэж?
  - EN: Why not try that delicious wine?
- この本はあの本ほどやさしくない。
  - MN: Энэ ном тийм ч амар биш.
  - EN: This book is not as easy as that one.

**アパート** (`0cf05b3a0d`)
- 兄はアパートをさがしています。
  - MN: Ах маань байр хайж байна.
  - EN: My brother is looking for an apartment.
- いいアパートね。
  - MN: Энэ бол гайхалтай орон сууц юм.
  - EN: This is a great apartment.

**あびる** (`a5aceb6426`)
- その時はシャワーを浴びていた。
  - MN: Би тэр үед шүршүүрт орж байсан.
  - EN: I was taking a shower then.
- シャワーを浴びてもよいでしょうか。
  - MN: Би шүршүүрт орж болох уу?
  - EN: May I take a shower?

**あまり** (`eac90e8e98`)
- この手の本はあまり読まない。
  - MN: Би ийм ном нэг их уншдаггүй.
  - EN: I don't read this kind of book much.
- フランス語ではあまり話しません。
  - MN: Би франц хэлээр тийм ч их ярьдаггүй.
  - EN: I don't speak French very much.

**ありがとう** (`93461820fe`)
- はるばる来てくれてありがとう。
  - MN: Та бүх замдаа ирсэн чинь сайхан байсан.
  - EN: It was nice of you to come all the way.
- そうおっしゃって下さってありがとう。
  - MN: Та ингэж хэлж байгаа нь их эелдэг юм.
  - EN: It's very kind of you to say so.

**ある** (`ac08788418`)
- 話があったら電話をかけて下さい。
  - MN: Надтай ярихыг хүсвэл над руу залгана уу.
  - EN: If you want to speak to me, please call me up.
- 木はたとえあってもほとんどない。
  - MN: Цөөн мод байсан ч юм уу.
  - EN: There were few, if any, trees.

**いい** (`e37a087c0f`)
- もう２、３ページ読みさえすればいい。
  - MN: Та дахиад хэдэн хуудас уншихад л хангалттай.
  - EN: You have only to read a few more pages.
- ダンスはスタイルをよくするのにいい。
  - MN: Бүжиглэх нь дүрсэнд сайн.
  - EN: Dancing is good for the figure.

**いかが** (`a3f296ad9a`)
- コンタクトを入れるというのはいかがでしょう？
  - MN: Контакт линз зүүвэл ямар вэ?
  - EN: How about wearing contact lenses?
- ベーコンかソーセージはいかがか。
  - MN: Та гахайн мах, хиам идэх үү?
  - EN: Would you like bacon or sausage?

**いくつ** (`026ae57b50`)
- あなたのお父さんはおいくつですか。
  - MN: Аав чинь хэдэн настай вэ?
  - EN: How old is your father?
- ウエストのサイズはいくつですか。
  - MN: Таны бэлхүүсний хэмжээ хэд вэ?
  - EN: What is your waist size?

**いくら** (`4fc98c6938`)
- このハンカチはいくらですか。
  - MN: Энэ алчуур хэд вэ?
  - EN: How much is this handkerchief?
- ヒルトンホテルまでいくらですか。
  - MN: Хилтон зочид буудлын үнэ хэд вэ?
  - EN: How much is the fare to the Hilton Hotel?

**いす** (`d305fa14a8`)
- ちょっと椅子をずらしてくれない？
  - MN: Та сандлаа жаахан хөдөлгөж болох уу?
  - EN: Could you move the chair a bit?
- イスはそのままにしておきなさい。
  - MN: Сандалуудыг байгаагаар нь үлдээгээрэй.
  - EN: Leave the chairs as they are.
