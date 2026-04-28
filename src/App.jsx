import { useEffect, useMemo, useState } from "react";
import "./App.css";

const FRIENDS_KEY = "hangout_friends";
const EVENTS_KEY = "hangout_events";

function makeId() {
  return Date.now().toString() + Math.random().toString(36).slice(2);
}

function formatMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`;
}

function formatDate(dateString) {
  return new Date(dateString).toLocaleString();
}

function getFriendName(friends, id) {
  return friends.find((friend) => friend.id === id)?.name || "Unknown";
}

function getFriendPhone(friends, id) {
  return friends.find((friend) => friend.id === id)?.phone || "";
}

function getEventTotal(event) {
  return event.bills.reduce((sum, bill) => sum + Number(bill.amount || 0), 0);
}

function calculateDebts(event, friends) {
  const net = {};

  event.participantIds.forEach((id) => {
    net[id] = 0;
  });

  event.bills.forEach((bill) => {
    const amount = Number(bill.amount || 0);
    const participants = bill.participantIds || event.participantIds;

    if (!amount || !bill.paidById || participants.length === 0) return;

    const splitAmount = amount / participants.length;

    participants.forEach((friendId) => {
      net[friendId] = (net[friendId] || 0) - splitAmount;
    });

    net[bill.paidById] = (net[bill.paidById] || 0) + amount;
  });

  const debtors = Object.entries(net)
    .filter(([, amount]) => amount < -0.01)
    .map(([id, amount]) => ({
      id,
      amount: Math.abs(amount),
    }));

  const creditors = Object.entries(net)
    .filter(([, amount]) => amount > 0.01)
    .map(([id, amount]) => ({
      id,
      amount,
    }));

  const debts = [];
  let i = 0;
  let j = 0;

  while (i < debtors.length && j < creditors.length) {
    const debtor = debtors[i];
    const creditor = creditors[j];

    const amount = Math.min(debtor.amount, creditor.amount);
    const key = `${debtor.id}->${creditor.id}`;

    debts.push({
      key,
      fromId: debtor.id,
      toId: creditor.id,
      amount,
      settled: Boolean(event.settlements?.[key]),
      fromName: getFriendName(friends, debtor.id),
      toName: getFriendName(friends, creditor.id),
      fromPhone: getFriendPhone(friends, debtor.id),
    });

    debtor.amount -= amount;
    creditor.amount -= amount;

    if (debtor.amount < 0.01) i++;
    if (creditor.amount < 0.01) j++;
  }

  return debts;
}

export default function App() {
  const [friends, setFriends] = useState([]);
  const [events, setEvents] = useState([]);
  const [loaded, setLoaded] = useState(false);

  const [page, setPage] = useState("home");
  const [selectedEventId, setSelectedEventId] = useState(null);

  useEffect(() => {
    const savedFriends = localStorage.getItem(FRIENDS_KEY);
    const savedEvents = localStorage.getItem(EVENTS_KEY);

    if (savedFriends) {
      setFriends(JSON.parse(savedFriends));
    }

    if (savedEvents) {
      setEvents(JSON.parse(savedEvents));
    }

    setLoaded(true);
  }, []);

  useEffect(() => {
    if (loaded) {
      localStorage.setItem(FRIENDS_KEY, JSON.stringify(friends));
    }
  }, [friends, loaded]);

  useEffect(() => {
    if (loaded) {
      localStorage.setItem(EVENTS_KEY, JSON.stringify(events));
    }
  }, [events, loaded]);

  const selectedEvent = events.find((event) => event.id === selectedEventId);

  function addFriend(friendData) {
    setFriends((prev) => [
      ...prev,
      {
        id: makeId(),
        name: friendData.name,
        phone: friendData.phone,
      },
    ]);
  }

  function updateFriend(updatedFriend) {
    setFriends((prev) =>
      prev.map((friend) =>
        friend.id === updatedFriend.id ? updatedFriend : friend
      )
    );
  }

  function deleteFriend(friendId) {
    setFriends((prev) => prev.filter((friend) => friend.id !== friendId));
  }

  function createEvent(eventData) {
    const newEvent = {
      id: makeId(),
      title: eventData.title,
      description: eventData.description,
      createdAt: new Date().toISOString(),
      participantIds: eventData.participantIds,
      bills: [
        {
          id: makeId(),
          amount: Number(eventData.amount),
          paidById: eventData.paidById,
          participantIds: eventData.participantIds,
          createdAt: new Date().toISOString(),
        },
      ],
      settlements: {},
    };

    setEvents((prev) => [newEvent, ...prev]);
    setPage("home");
  }

  function updateEvent(eventId, updates) {
    setEvents((prev) =>
      prev.map((event) =>
        event.id === eventId ? { ...event, ...updates } : event
      )
    );
  }

  function deleteEvent(eventId) {
    setEvents((prev) => prev.filter((event) => event.id !== eventId));
    setSelectedEventId(null);
    setPage("home");
  }

  function addBill(eventId, billData) {
    setEvents((prev) =>
      prev.map((event) =>
        event.id === eventId
          ? {
              ...event,
              bills: [
                ...event.bills,
                {
                  id: makeId(),
                  amount: Number(billData.amount),
                  paidById: billData.paidById,
                  participantIds: event.participantIds,
                  createdAt: new Date().toISOString(),
                },
              ],
            }
          : event
      )
    );
  }

  function toggleSettlement(eventId, debtKey) {
    setEvents((prev) =>
      prev.map((event) =>
        event.id === eventId
          ? {
              ...event,
              settlements: {
                ...event.settlements,
                [debtKey]: !event.settlements?.[debtKey],
              },
            }
          : event
      )
    );
  }

  if (!loaded) {
    return (
      <div className="loading-screen">
        <div className="loader"></div>
        <p>Loading app...</p>
      </div>
    );
  }

  return (
    <div className="app">
      <header className="header">
        <div>
          <h1>Hangout Bill Tracker</h1>
        </div>

        <div className="header-actions">
          <button onClick={() => setPage("home")}>Events</button>
          <button onClick={() => setPage("createEvent")}>Create Event</button>
          <button onClick={() => setPage("friends")}>Add Friend</button>
        </div>
      </header>

      <main className="layout">
        <section className="main-panel">
          {page === "home" && (
            <EventsPage
              events={events}
              friends={friends}
              onOpenEvent={(eventId) => {
                setSelectedEventId(eventId);
                setPage("eventDetails");
              }}
              onCreateEvent={() => setPage("createEvent")}
            />
          )}

          {page === "createEvent" && (
            <CreateEventPage
              friends={friends}
              onCreateEvent={createEvent}
              onCancel={() => setPage("home")}
            />
          )}

          {page === "friends" && (
            <FriendsPage
              friends={friends}
              onAddFriend={addFriend}
              onUpdateFriend={updateFriend}
              onDeleteFriend={deleteFriend}
            />
          )}

          {page === "eventDetails" && selectedEvent && (
            <EventDetailsPage
              event={selectedEvent}
              friends={friends}
              onBack={() => setPage("home")}
              onUpdateEvent={updateEvent}
              onDeleteEvent={deleteEvent}
              onAddBill={addBill}
              onToggleSettlement={toggleSettlement}
            />
          )}
        </section>

        <aside className="friends-sidebar">
          <h2>Friends</h2>

          {friends.length === 0 ? (
            <p className="muted">No friends added yet.</p>
          ) : (
            friends.map((friend) => (
              <div className="friend-mini-card" key={friend.id}>
                <strong>{friend.name}</strong>
                <span>{friend.phone || "No phone number"}</span>
              </div>
            ))
          )}
        </aside>
      </main>
    </div>
  );
}

function EventsPage({ events, friends, onOpenEvent, onCreateEvent }) {
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState("newest");

  const visibleEvents = useMemo(() => {
    let result = events.filter((event) =>
      event.title.toLowerCase().includes(search.toLowerCase())
    );

    if (sortBy === "newest") {
      result = [...result].sort(
        (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
      );
    }

    if (sortBy === "price") {
      result = [...result].sort((a, b) => getEventTotal(b) - getEventTotal(a));
    }

    return result;
  }, [events, search, sortBy]);

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Events</h2>
          <p>Click an event to see who owes who.</p>
        </div>

        <button className="primary-btn" onClick={onCreateEvent}>
          + Create Event
        </button>
      </div>

      <div className="toolbar">
        <input
          type="text"
          placeholder="Search event by title..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select value={sortBy} onChange={(e) => setSortBy(e.target.value)}>
          <option value="newest">Sort by newest</option>
          <option value="price">Sort by highest price</option>
        </select>
      </div>

      {visibleEvents.length === 0 ? (
        <div className="empty-card">
          <h3>No events yet</h3>
          <p>Create an event after adding friends.</p>
        </div>
      ) : (
        <div className="event-grid">
          {visibleEvents.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              friends={friends}
              onClick={() => onOpenEvent(event.id)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function EventCard({ event, friends, onClick }) {
  const debts = calculateDebts(event, friends);
  const unpaidCount = debts.filter((debt) => !debt.settled).length;
  const firstBill = event.bills[0];

  return (
    <button className="event-card" onClick={onClick}>
      <div className="card-top">
        <h3>{event.title}</h3>

        <span className={unpaidCount === 0 ? "paid-pill" : "unpaid-pill"}>
          {unpaidCount === 0 ? "✅ Paid" : "❌ Unpaid"}
        </span>
      </div>

      <p>
        <strong>Paid by:</strong> {getFriendName(friends, firstBill?.paidById)}
      </p>

      <p>
        <strong>Date:</strong> {formatDate(event.createdAt)}
      </p>

      <p>
        <strong>Total:</strong> {formatMoney(getEventTotal(event))}
      </p>

      <p>
        <strong>Pending payments:</strong> {unpaidCount}
      </p>
    </button>
  );
}

function CreateEventPage({ friends, onCreateEvent, onCancel }) {
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [paidById, setPaidById] = useState("");
  const [participantIds, setParticipantIds] = useState([]);

  function toggleParticipant(friendId) {
    setParticipantIds((prev) =>
      prev.includes(friendId)
        ? prev.filter((id) => id !== friendId)
        : [...prev, friendId]
    );
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!title.trim()) {
      alert("Please enter an event title.");
      return;
    }

    if (!amount || Number(amount) <= 0) {
      alert("Please enter a valid price.");
      return;
    }

    if (!paidById) {
      alert("Please select the person who paid.");
      return;
    }

    const finalParticipants = participantIds.includes(paidById)
      ? participantIds
      : [...participantIds, paidById];

    if (finalParticipants.length === 0) {
      alert("Please select at least one participant.");
      return;
    }

    onCreateEvent({
      title,
      amount,
      description,
      paidById,
      participantIds: finalParticipants,
    });
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Create Event</h2>
          <p>The date is automatically saved when the event is created.</p>
        </div>

        <button onClick={onCancel}>Cancel</button>
      </div>

      {friends.length === 0 ? (
        <div className="empty-card">
          <h3>Add friends first</h3>
          <p>You need friends before creating an event.</p>
        </div>
      ) : (
        <form className="form-card" onSubmit={handleSubmit}>
          <label>Event title</label>
          <input
            type="text"
            placeholder="Example: Friday dinner"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <label>Price</label>
          <input
            type="number"
            placeholder="Example: 120"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
          />

          <label>Description</label>
          <textarea
            placeholder="Small note about the event..."
            value={description}
            onChange={(e) => setDescription(e.target.value)}
          />

          <label>Who paid?</label>
          <div className="chip-list">
            {friends.map((friend) => (
              <button
                type="button"
                key={friend.id}
                className={paidById === friend.id ? "chip selected" : "chip"}
                onClick={() => setPaidById(friend.id)}
              >
                {friend.name}
              </button>
            ))}
          </div>

          <label>Who was there?</label>
          <div className="chip-list">
            {friends.map((friend) => (
              <button
                type="button"
                key={friend.id}
                className={
                  participantIds.includes(friend.id) ? "chip selected" : "chip"
                }
                onClick={() => toggleParticipant(friend.id)}
              >
                {friend.name}
              </button>
            ))}
          </div>

          <button className="primary-btn" type="submit">
            Save Event
          </button>
        </form>
      )}
    </div>
  );
}

function FriendsPage({ friends, onAddFriend, onUpdateFriend, onDeleteFriend }) {
  const [editingId, setEditingId] = useState(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");

  function resetForm() {
    setEditingId(null);
    setName("");
    setPhone("");
  }

  function handleSubmit(e) {
    e.preventDefault();

    if (!name.trim()) {
      alert("Please enter a name.");
      return;
    }

    if (editingId) {
      onUpdateFriend({
        id: editingId,
        name,
        phone,
      });
    } else {
      onAddFriend({
        name,
        phone,
      });
    }

    resetForm();
  }

  function startEdit(friend) {
    setEditingId(friend.id);
    setName(friend.name);
    setPhone(friend.phone);
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Friends</h2>
          <p>Add people you usually hang out with.</p>
        </div>
      </div>

      <form className="form-card" onSubmit={handleSubmit}>
        <label>Name</label>
        <input
          type="text"
          placeholder="Friend name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />

        <label>Phone number</label>
        <input
          type="tel"
          placeholder="Friend phone number"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />

        <div className="button-row">
          <button className="primary-btn" type="submit">
            {editingId ? "Update Friend" : "Add Friend"}
          </button>

          {editingId && (
            <button type="button" onClick={resetForm}>
              Cancel Edit
            </button>
          )}
        </div>
      </form>

      <div className="friend-list">
        {friends.map((friend) => (
          <div className="friend-card" key={friend.id}>
            <div>
              <h3>{friend.name}</h3>
              <p>{friend.phone || "No phone number"}</p>
            </div>

            <div className="button-row">
              <button onClick={() => startEdit(friend)}>Edit</button>

              <button
                className="danger-btn"
                onClick={() => onDeleteFriend(friend.id)}
              >
                Delete
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function EventDetailsPage({
  event,
  friends,
  onBack,
  onUpdateEvent,
  onDeleteEvent,
  onAddBill,
  onToggleSettlement,
}) {
  const debts = calculateDebts(event, friends);

  const [editing, setEditing] = useState(false);

  const [title, setTitle] = useState(event.title);
  const [description, setDescription] = useState(event.description || "");

  const [editedParticipantIds, setEditedParticipantIds] = useState(
    event.participantIds || []
  );

  const [newAmount, setNewAmount] = useState("");
  const [newPaidById, setNewPaidById] = useState("");

  useEffect(() => {
    setTitle(event.title);
    setDescription(event.description || "");
    setEditedParticipantIds(event.participantIds || []);
  }, [event.id, event.title, event.description, event.participantIds]);

  function toggleEditedParticipant(friendId) {
    setEditedParticipantIds((prev) =>
      prev.includes(friendId)
        ? prev.filter((id) => id !== friendId)
        : [...prev, friendId]
    );
  }

  function saveChanges() {
    if (!title.trim()) {
      alert("Title cannot be empty.");
      return;
    }

    if (editedParticipantIds.length === 0) {
      alert("An event needs at least one person.");
      return;
    }

    const payerIds = event.bills.map((bill) => bill.paidById);

    const finalParticipantIds = Array.from(
      new Set([...editedParticipantIds, ...payerIds])
    );

    const updatedBills = event.bills.map((bill) => ({
      ...bill,
      participantIds: finalParticipantIds,
    }));

    onUpdateEvent(event.id, {
      title,
      description,
      participantIds: finalParticipantIds,
      bills: updatedBills,
    });

    setEditing(false);
  }

  function cancelEditing() {
    setTitle(event.title);
    setDescription(event.description || "");
    setEditedParticipantIds(event.participantIds || []);
    setEditing(false);
  }

  function handleAddBill(e) {
    e.preventDefault();

    if (!newAmount || Number(newAmount) <= 0) {
      alert("Enter a valid amount.");
      return;
    }

    if (!newPaidById) {
      alert("Select who paid.");
      return;
    }

    onAddBill(event.id, {
      amount: newAmount,
      paidById: newPaidById,
    });

    setNewAmount("");
    setNewPaidById("");
  }

  function createSmsLink(debt) {
    const message = `Hi ${debt.fromName}, reminder for "${event.title}": you owe ${debt.toName} ${formatMoney(
      debt.amount
    )}.`;

    return `sms:${debt.fromPhone}?body=${encodeURIComponent(message)}`;
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h2>Event Details</h2>
        </div>

        <button onClick={onBack}>Back</button>
      </div>

      <div className="details-card">
        {editing ? (
          <>
            <label>Event title</label>
            <input value={title} onChange={(e) => setTitle(e.target.value)} />

            <label>Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <label>People in this event</label>
            <p className="muted">
              This shows all saved friends. Select anyone who was part of this
              event, including friends added after the event was created.
            </p>

            <div className="chip-list">
              {friends.map((friend) => (
                <button
                  type="button"
                  key={friend.id}
                  className={
                    editedParticipantIds.includes(friend.id)
                      ? "chip selected"
                      : "chip"
                  }
                  onClick={() => toggleEditedParticipant(friend.id)}
                >
                  {friend.name}
                </button>
              ))}
            </div>

            <div className="button-row">
              <button className="primary-btn" onClick={saveChanges}>
                Save Changes
              </button>

              <button onClick={cancelEditing}>Cancel</button>
            </div>
          </>
        ) : (
          <>
            <h2>{event.title}</h2>
            <p className="muted">Created: {formatDate(event.createdAt)}</p>
            <p>{event.description || "No description added."}</p>

            <h3>People in this event</h3>

            <div className="chip-list">
              {event.participantIds.map((friendId) => (
                <span className="chip selected" key={friendId}>
                  {getFriendName(friends, friendId)}
                </span>
              ))}
            </div>

            <div className="button-row">
              <button onClick={() => setEditing(true)}>Edit Event</button>

              <button
                className="danger-btn"
                onClick={() => onDeleteEvent(event.id)}
              >
                Delete Event
              </button>
            </div>
          </>
        )}
      </div>

      <h2>Bills</h2>

      <div className="bill-list">
        {event.bills.map((bill) => (
          <div className="bill-card" key={bill.id}>
            <strong>{getFriendName(friends, bill.paidById)}</strong> paid{" "}
            <strong>{formatMoney(bill.amount)}</strong>
            <p>{formatDate(bill.createdAt)}</p>
          </div>
        ))}
      </div>

      <form className="form-card" onSubmit={handleAddBill}>
        <h3>Add Another Bill</h3>

        <label>Amount</label>
        <input
          type="number"
          placeholder="Example: 40"
          value={newAmount}
          onChange={(e) => setNewAmount(e.target.value)}
        />

        <label>Who paid?</label>
        <div className="chip-list">
          {friends
            .filter((friend) => event.participantIds.includes(friend.id))
            .map((friend) => (
              <button
                type="button"
                key={friend.id}
                className={newPaidById === friend.id ? "chip selected" : "chip"}
                onClick={() => setNewPaidById(friend.id)}
              >
                {friend.name}
              </button>
            ))}
        </div>

        <button className="primary-btn" type="submit">
          Add Bill
        </button>
      </form>

      <h2>Who Owes Who</h2>

      {debts.length === 0 ? (
        <div className="empty-card">
          <h3>✅ Everyone is even</h3>
          <p>No one owes anything for this event.</p>
        </div>
      ) : (
        <div className="debt-list">
          {debts.map((debt) => (
            <div className="debt-card" key={debt.key}>
              <div>
                <h3>
                  {debt.settled ? "✅" : "❌"} {debt.fromName} owes{" "}
                  {debt.toName}
                </h3>

                <p className="big-money">{formatMoney(debt.amount)}</p>
              </div>

              <div className="button-row">
                <button onClick={() => onToggleSettlement(event.id, debt.key)}>
                  {debt.settled ? "Mark Unpaid" : "Mark Paid"}
                </button>

                {!debt.settled && debt.fromPhone && (
                  <a className="sms-btn" href={createSmsLink(debt)}>
                    Text Reminder
                  </a>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}