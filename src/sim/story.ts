/** Notes left by the people who came before. No single note explains everything. Each is under 60 words. */
export interface Note { id: string; by: string; text: string; tape?: boolean }
export const NOTES: Note[] = [
  { id: 'n01', by: 'Pencil, on the back of a feed receipt', text: 'Night 2. It just stood by the pump house until the sun came up. Didn’t come closer. Didn’t leave either. Easiest two hundred bucks I ever made. Staying a third.' },
  { id: 'n02', by: 'Ledger page, neat blue ink', text: 'Payment 14, D. Orr, 3 nights. Payment 15, D. Orr, 4 nights. Payment 16, withheld. New listing goes up Monday. Do not leave the place empty over the weekend.' },
  { id: 'n03', by: 'Torn notebook, shaky capitals', text: 'DON’T USE THE SAME BED. IT LOOKED UNDER THE FIRST ONE BEFORE IT EVEN LOOKED AT THE DOOR.' },
  { id: 'n04', by: 'Letter, never mailed', text: 'Mom, the job is weird but it pays. The man at the gate doesn’t come in. He counts the money through the fence. I asked who lived here before. He said “people like you.” Home by Sunday.' },
  { id: 'n05', by: 'Tape, a man breathing hard', tape: true, text: 'Okay. Okay. Flashlight stops it, but only for, like, a second. It’s not scared. It’s thinking about it. You can see it thinking about it.' },
  { id: 'n06', by: 'Deputy’s field card', text: 'Spoke with neighbor two miles east. Lost no stock in eleven years. Lost a herd in one week the spring nobody was working at the ranch. Told him to buy a better fence.' },
  { id: 'n07', by: 'Child’s handwriting, very old paper', text: 'Papa says we can not move to town because then it will go looking. I said looking for what. He said go to bed.' },
  { id: 'n08', by: 'Marker on a cupboard door', text: 'COUNT THE KNOCKS. It goes round the whole house first. The place it knocks twice is the place it comes in.' },
  { id: 'n09', by: 'Typed, unsigned', text: 'The rate goes up each night because fewer of them stay. That is the only reason. Someone has to be there. It does not have to be the same someone.' },
  { id: 'n10', by: 'Tape, a woman, whispering', tape: true, text: 'The bugs stopped. If you’re hearing this and the bugs stop, get off the porch. Don’t run. It likes it when you run.' },
  { id: 'n11', by: 'Survey map, writing in the margin', text: 'Tunnel under barn is not on the 1931 plan. No tool marks. Walls are worn smooth to about shoulder height. Whose shoulder?' },
  { id: 'n12', by: 'Page from a game warden’s log', text: 'Winter with the ranch shut: tracks at the county road, then the school, then the clinic. Ranch reopened in March. Tracks stopped at the fence. Nobody asked me why.' },
  { id: 'n13', by: 'Napkin', text: 'Shot it square in the chest, twice. It looked annoyed. Got maybe a half minute out of it. Bring more shells, or better, bring a car.' },
  { id: 'n14', by: 'Owner’s letterhead, last page only', text: '…so you may call it cruel, but count the years, and count the towns. I pay well. I pay every time they walk out. I have never once locked that gate.' },
  { id: 'n15', by: 'Scratched into a table', text: 'Night 5. Nobody gets past 5 because by 5 it knows where you sleep.' },
  { id: 'n16', by: 'Work order', text: 'Repair south fence only. Leave the holes on the north side. It has never used them and we would like to keep it that way.' },
];
