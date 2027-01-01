## Search from your address bar

Add Bang as a search engine in the settings of your browser:

- **Name**: `Bang`, or whatever you like
- **Shortcut**: `bd`, or any other word
- **Address**: `https://bang.jaw.dev/?q=%s`

In Chrome it's under Settings → Search engine → Manage search engines → Add, in Edge under Settings → Privacy, search, and services → Address bar and search → Manage search engines → Add. In Firefox, save the address as a bookmark and give it the shortcut as its keyword.

From then on, everything below also works in your address bar.

## Search

| Type         | What happens                                                     |
| ------------ | ---------------------------------------------------------------- |
| `cats`       | Searches with the search engine from your preferences            |
| `!g cats`    | Searches with a [built-in bang](/bangs)                          |
| `!g`         | Opens the front page of a built-in bang                          |
| `!yours`     | Opens your own action or tab group                               |
| `!find cats` | Looks through your bookmarks, actions, notes, tabs and reminders |
| `@bm cats`   | Looks through one list, here your bookmarks                      |

## Pages

| Type                             | Page                    |
| -------------------------------- | ----------------------- |
| `@a`, `@action`, `@actions`      | Actions                 |
| `@bm`, `@bookmark`, `@bookmarks` | Bookmarks               |
| `@r`, `@remind`, `@reminders`    | Reminders               |
| `@t`, `@tab`, `@tabs`            | Tab groups              |
| `@n`, `@note`, `@notes`          | Notes                   |
| `@b`, `@bang`, `@bangs`          | Built-in bangs          |
| `@s`, `@settings`                | Settings                |
| `@d`, `@data`                    | Exporting and importing |
| `@api`                           | API docs                |
| `@am`, `@admin`                  | Admin pages             |
| `@u`, `@users`                   | Users, for admins       |
| `@bgh`                           | Bang on GitHub          |

Words after the name of a list look through that list.

## Bookmarks

Type `!bm [title] address`. Without a title, Bang asks the page for its own.

- `!bm https://example.com`
- `!bm Something to read https://example.com`
- `!bm --hide https://example.com` keeps it out of sight

## Actions

An action opens an address when you type its trigger. In the [list of actions](/actions) you can also create ones that search: put `{query}` where the words should go.

- `!add !docs https://example.com` creates an action
- `!add --hide !docs https://example.com` creates a hidden one
- `!edit !docs !manual` changes the trigger, also of a tab group
- `!edit !docs https://example.com/new` changes the address
- `!edit !docs !manual https://example.com/new` changes both
- `!del !docs` deletes it, also if it's a tab group

## Notes

Type `!note [title |] text`. The text can be Markdown.

- `!note Wi-Fi | The password is on the router`
- `!note Remember the milk`
- `!note --hide Diary | Dear diary`

## Reminders

Type `!remind [when] text`. Bang emails you when it's due. `when` is `daily`, `weekly`, `monthly` or a day such as `2030-02-15`, `2/15/2030` or `feb-15`. Without it, your [preferences](/settings/preferences) count.

- `!remind Take out the trash`
- `!remind weekly Water the plants`
- `!remind feb-15 Valentine's day`
- `!remind monthly | Pay the bills | https://example.com` adds details to it
- `!remind https://example.com` reminds you of a page

## Hidden items

Bookmarks, notes and actions can be hidden after you set a password for them in your [settings](/settings/account). They stay out of lists and searches until you enter it, and then show for 30 minutes.

## Save from any page

Create a bookmark in your browser and paste one of these as its address.

To bookmark the page you're on:

```
javascript:location.href='https://bang.jaw.dev/?q='+encodeURIComponent('!bm '+location.href)
```

To create an action for it:

```
javascript:(()=>{const trigger=prompt('Trigger');if(trigger)location.href='https://bang.jaw.dev/?q='+encodeURIComponent('!add '+trigger+' '+location.href)})()
```

To write a note:

```
javascript:(()=>{const text=prompt('Title | Text');if(text)location.href='https://bang.jaw.dev/?q='+encodeURIComponent('!note '+text)})()
```
