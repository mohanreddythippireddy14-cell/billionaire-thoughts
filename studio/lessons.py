"""Reviewed examples only. The same functions supply the film text and the answers."""
import contextlib
import hashlib
import inspect
import io
import textwrap
from dataclasses import dataclass


@dataclass(frozen=True)
class Lesson:
    key: str
    topic: str
    hook: str
    wrong: str
    answer: str
    beats: tuple
    takeaway: str
    code: str
    title: str

    @property
    def fingerprint(self):
        return hashlib.sha256(self.code.encode()).hexdigest()

    @property
    def description(self):
        return (self.hook + '\n\n' + (self.code if '<' not in self.code else 'Test whether 4 is above 2 and at most 4.') + '\n\n' +
                ' '.join(b[1] for b in self.beats) + ' ' + self.takeaway +
                '\n\nPython 3 • Trace it by hand, then run it yourself. #Python #Shorts')


LESSONS = []


def lesson(topic, hook, wrong, answer, beats, takeaway, title):
    def register(fn):
        code = textwrap.dedent(inspect.getsource(fn).split('def ' + fn.__name__ + '():\n')[1]).strip()
        buf = io.StringIO()
        with contextlib.redirect_stdout(buf):
            fn()
        actual = buf.getvalue().rstrip('\n')
        if actual != answer or wrong == answer:
            raise ValueError(f'{fn.__name__}: expected {answer}, got {actual}')
        if len(beats) != 3 or any(not 1 <= b[0] <= len(code.splitlines()) for b in beats):
            raise ValueError('Check trace lines')
        item = Lesson(fn.__name__, topic, hook, wrong, actual, beats, takeaway, code, title)
        if any(x.key == item.key or x.fingerprint == item.fingerprint or x.title == title for x in LESSONS):
            raise ValueError('Duplicate lesson')
        LESSONS.append(item)
        return fn
    return register


@lesson('Objects', 'One list or two?', '[2, 5]', '[2, 5, 9]', (
    (1, 'The name a points to a list.', 'alias', 'a', '2 5'),
    (2, 'Now b points to that same list.', 'alias', 'a b', '2 5'),
    (3, 'Appending through b changes what a sees.', 'alias', 'a b', '2 5 9')),
    'Use b = a.copy() for a separate outer list.', 'Python lists: can editing b change a?')
def alias():
    a = [2, 5]
    b = a
    b.append(9)
    print(a)


@lesson('Sequences', 'Where did the 8 go?', '20', '12', (
    (1, 'The first value is 2.', 'strip', '2 4 6 8', '0'),
    (1, 'Each step adds 2. The stop value is excluded.', 'strip', '2 4 6 8', '0 1 2'),
    (2, 'Only three numbers enter the sum.', 'math', '2 + 4 + 6', '12')),
    'Use range(2, 9, 2) to include 8.', 'Where does Python range stop?')
def endpoint():
    nums = range(2, 8, 2)
    print(sum(nums))


@lesson('Logic', 'Can zero pick a name?', '0', 'guest', (
    (1, 'Zero is a valid score, but it is falsy.', 'math', 'bool(0)', 'False'),
    (2, 'The or operator moves to the next value.', 'strip', '0 guest', '1'),
    (2, 'It returns that value, even if it is text.', 'math', '0 or "guest"', 'guest')),
    'If zero matters, check for None explicitly.', 'Python or can replace a perfectly good zero')
def fallback():
    score = 0
    print(score or "guest")


@lesson('Sequences', 'Which letters survive?', 'ACE', 'FDB', (
    (1, 'Start with six letters.', 'strip', 'A B C D E F', ''),
    (2, 'A negative step starts at the right edge here.', 'strip', 'A B C D E F', '5'),
    (2, 'Move left two places each time.', 'strip', 'A B C D E F', '5 3 1')),
    'Read the selected letters from right to left.', 'Decode Python slices with a negative step')
def backwards():
    word = "ABCDEF"
    print(word[::-2])


@lesson('Logic', 'Does 4 pass both tests?', 'False', 'True', (
    (1, 'Start with the value 4.', 'math', 'x', '4'),
    (2, 'First check the lower bound.', 'math', '2 < 4', 'True'),
    (2, 'Equality is allowed at the upper bound.', 'math', '4 <= 4', 'True')),
    'Both comparisons must pass. Here they do.', 'How a chained comparison works in Python')
def bounds():
    x = 4
    print(2 < x <= 4)


@lesson('Objects', 'Where is the sorted list?', '[1, 3]', 'None', (
    (1, 'Start with the larger number first.', 'strip', '3 1', ''),
    (2, 'The method rearranges the original list.', 'strip', '1 3', '0 1'),
    (2, 'The method returns None, which goes into b.', 'math', 'b', 'None')),
    'Use b = sorted(a) to get a new list.', 'What exactly does Python list.sort() return?')
def sorting():
    a = [3, 1]
    b = a.sort()
    print(b)


@lesson('Logic', 'Does minus win?', '9', '-9', (
    (1, 'The exponent is applied first.', 'math', '3 ** 2', '9'),
    (1, 'The minus sign applies to the whole result.', 'math', '-(3 ** 2)', '-9'),
    (2, 'The variable holds a negative number.', 'math', 'x', '-9')),
    'Write (-3) ** 2 to square the negative base.', 'The parentheses that change a Python power')
def power():
    x = -3 ** 2
    print(x)


@lesson('Objects', 'Two keys or just one?', '2', '1', (
    (1, 'The dictionary starts with one numeric key.', 'math', '1', '"A"'),
    (2, 'True compares equal to 1 and has the same hash.', 'math', 'True == 1', 'True'),
    (2, 'The second assignment replaces the value.', 'math', '1', '"B"')),
    'Equal numeric keys share one dictionary entry.', 'True and 1 collide in a Python dictionary')
def keys():
    d = {1: "A"}
    d[True] = "B"
    print(len(d))


@lesson('Sequences', 'Who loses a partner?', '3', '2', (
    (1, 'There are three letters.', 'strip', 'A B C', ''),
    (2, 'Only two digits are available.', 'strip', '1 2', '0 1'),
    (3, 'The last letter has no match, so zip stops.', 'strip', 'A1 B2 C', '0 1')),
    'Use strict=True to catch mismatched lengths.', 'Why Python zip drops an extra item')
def pairs():
    a = "ABC"
    b = "12"
    print(len(list(zip(a, b))))


@lesson('Objects', 'Did a grow too?', '[4, 7]', '[4]', (
    (1, 'The original list contains a single number.', 'math', 'a', '[4]'),
    (2, 'A full slice creates another outer list.', 'math', 'b = a[:]', '[4]'),
    (3, 'Only the new list grows.', 'math', 'b', '[4, 7]')),
    'The original a still holds just one number.', 'A full slice copies the outer Python list')
def copy_list():
    a = [4]
    b = a[:]
    b.append(7)
    print(a)


@lesson('Logic', 'Is "False" truthy?', 'False', 'True', (
    (1, 'The quotes make this a string.', 'strip', 'F a l s e', ''),
    (1, 'There are five characters inside.', 'math', 'len(s)', '5'),
    (2, 'Every nonempty Python string is truthy.', 'math', 'bool(s)', 'True')),
    'Compare the text explicitly to parse a flag.', 'How does Python read a string flag?')
def truth():
    s = "False"
    print(bool(s))


@lesson('Sequences', 'Can you sum it twice?', '9', '0', (
    (1, 'An iterator delivers one item at a time.', 'strip', '2 3 4', ''),
    (2, 'The first sum consumes all three items.', 'math', '2 + 3 + 4', '9'),
    (3, 'The second sum starts with nothing left.', 'math', 'sum([])', '0')),
    'Keep a list if you need to loop over it twice.', 'What happens on the second pass in Python?')
def exhausted():
    it = iter([2, 3, 4])
    sum(it)
    print(sum(it))


@lesson('Sequences', 'How long is this slice?', '5', '2', (
    (1, 'The last index is 3.', 'strip', 'C O D E', ''),
    (2, 'The slice starts at index 2.', 'strip', 'C O D E', '2'),
    (2, 'Python clips the stop at the end.', 'strip', 'C O D E', '2 3')),
    'A slice can overshoot. A single index cannot.', 'A Python slice can go past the end')
def overshoot():
    s = "CODE"
    print(len(s[2:7]))


@lesson('Objects', 'Which numbers stay?', '[1, 0]', '[0, 2]', (
    (1, 'Here the values differ from their positions.', 'strip', '1 0 2', ''),
    (2, 'Remove searches for the value 1.', 'strip', '1 0 2', '0'),
    (2, 'The other two elements slide left.', 'strip', '0 2', '0 1')),
    'To remove by position, use pop(index).', 'Removing a value versus an index in Python')
def removal():
    a = [1, 0, 2]
    a.remove(1)
    print(a)


@lesson('Logic', 'Which way is down?', '-2', '-3', (
    (1, 'Ordinary division gives a negative fraction.', 'math', '-7 / 3', '-2.33...'),
    (1, 'Floor division rounds toward negative infinity.', 'strip', '-3 -2 -1 0', '0'),
    (2, 'The next lower integer is minus three.', 'math', '-7 // 3', '-3')),
    'Converting -7 / 3 with int() would give -2.', 'Python floor division with negative numbers')
def floor():
    x = -7 // 3
    print(x)


@lesson('Objects', 'Did both rows change?', '0', '8', (
    (1, 'Create one inner list.', 'alias', 'row', '0'),
    (2, 'Both slots point to the same inner list.', 'alias', '0 1', '0'),
    (3, 'Slot zero edits the list seen by slot one.', 'alias', '0 1', '8')),
    'Build each row separately with a comprehension.', 'The shared row trap in Python grids')
def grid():
    row = [0]
    g = [row] * 2
    g[0][0] = 8
    print(g[1][0])


@lesson('Sequences', 'Where does it start?', '1', '2', (
    (1, 'A appears in two different places.', 'strip', 'A B A C', '0 2'),
    (2, 'The search begins at index 1.', 'strip', 'A B A C', '1 2 3'),
    (2, 'The next A is at index 2 in the full string.', 'strip', 'A B A C', '2')),
    'The start argument skips earlier matches.', 'Python find returns the original index')
def find_start():
    s = "ABAC"
    print(s.find("A", 1))


@lesson('Logic', 'Will this divide by zero?', 'Error', '0', (
    (1, 'The left operand is zero.', 'math', 'x', '0'),
    (2, 'Zero is falsy, so and stops here.', 'strip', '0 10/x', '0'),
    (2, 'The division never runs.', 'math', 'x and 10/x', '0')),
    'Short-circuiting can skip a risky calculation.', 'Will this Python expression crash?')
def short_circuit():
    x = 0
    print(x and 10/x)


@lesson('Logic', 'Can values trade places?', '4 4', '4 9', (
    (1, 'Start with two different numbers.', 'strip', '9 4', ''),
    (2, 'Python evaluates the right side first.', 'math', 'b, a', '4, 9'),
    (2, 'Then it assigns both values in order.', 'strip', '4 9', '0 1')),
    'No temporary variable is needed for this swap.', 'Swap two Python variables in one line')
def swap():
    a, b = 9, 4
    a, b = b, a
    print(a, b)


TRIAL = LESSONS.pop()
